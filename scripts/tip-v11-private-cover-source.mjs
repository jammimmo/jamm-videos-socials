import { createHash } from 'node:crypto';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { MAX_TIP_SUBJECT_VISUAL_BYTES, readTipSubjectVisual } from './render-tip-subject-cover.mjs';
import { TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';
import { requestTipSubjectCoverSourceOidc, TipWorkflowOidcUnavailableError } from './tip-v11-workflow-oidc.mjs';

const unavailable = 'visual_temporarily_unavailable';
const rejected = 'visual_rejected';
const sha = /^[a-f0-9]{64}$/u;
const retryDelayMs = 250;

async function readExactImage(response) {
  const declared = response.headers.get('Content-Length') ?? '';
  const size = /^[1-9][0-9]{0,6}$/u.test(declared) ? Number(declared) : 0;
  const mime = response.headers.get('Content-Type');
  const encoding = response.headers.get('Content-Encoding');
  if (!response.body || size < 1 || size > MAX_TIP_SUBJECT_VISUAL_BYTES
    || (mime !== 'image/png' && mime !== 'image/jpeg') || (encoding !== null && encoding !== 'identity')) {
    await response.body?.cancel().catch(() => {});
    return { status: rejected };
  }

  const bytes = Buffer.alloc(size);
  const reader = response.body.getReader();
  let offset = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > size) {
        await reader.cancel().catch(() => {});
        return { status: rejected };
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } catch {
    await reader.cancel().catch(() => {});
    return { status: unavailable };
  } finally {
    reader.releaseLock();
  }
  return offset === size ? { bytes, mime } : { status: rejected };
}

async function fetchExactImage(sourceUrl, headers, request) {
  let response;
  try {
    response = await request(new URL(sourceUrl), {
      method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10_000), headers,
    });
  } catch {
    return { status: unavailable };
  }
  if (response.redirected || response.status !== 200) {
    await response.body?.cancel().catch(() => {});
    if (response.redirected) return { status: rejected };
    if (response.status === 408 || response.status === 429 || (response.status >= 500 && response.status <= 599)) {
      return { status: unavailable };
    }
    return { status: response.status === 404 ? 'visual_unavailable' : rejected };
  }
  return readExactImage(response);
}

/** Fetch only the photo selected by the immutable job for this one renderer attempt. */
export async function stagePrivateTipCoverSource(target, sourceVisualSha256, env, { request, fetchToken }) {
  const url = new URL(env.TIP_CALLBACK_URL);
  const attempt = target.url.searchParams.get('attempt');
  if (url.origin !== TIP_DELIVERY_ORIGIN || url.pathname !== '/api/tour/callback' || url.username || url.password || url.hash
    || url.searchParams.size !== 1 || url.searchParams.get('attempt') !== attempt || !sha.test(sourceVisualSha256)) return { status: rejected };
  if (!isAbsolute(env.RUNNER_TEMP ?? '') || typeof request !== 'function' || typeof fetchToken !== 'function') return { status: 'runner_unavailable' };

  let scratchRoot;
  try {
    scratchRoot = await realpath(env.RUNNER_TEMP);
  } catch {
    return { status: 'runner_unavailable' };
  }

  let oidc;
  try {
    oidc = await requestTipSubjectCoverSourceOidc(target.jobId, attempt, sourceVisualSha256, env, fetchToken);
  } catch (error) {
    return { status: error instanceof TipWorkflowOidcUnavailableError ? unavailable : rejected };
  }
  url.searchParams.set('action', 'tip-v11-cover-source');
  const headers = {
    Accept: 'image/png, image/jpeg', 'Accept-Encoding': 'identity', Authorization: `Bearer ${target.token}`,
    'X-Job-Id': target.jobId, 'X-Tip-Workflow-OIDC': oidc, 'X-Tip-Source-Visual-Sha256': sourceVisualSha256,
  };
  let image = await fetchExactImage(url.href, headers, request);
  if (image.status === unavailable) {
    await wait(retryDelayMs);
    image = await fetchExactImage(url.href, headers, request);
  }
  if (image.status) return image;
  try {
    if (createHash('sha256').update(image.bytes).digest('hex') !== sourceVisualSha256
      || readTipSubjectVisual(image.bytes).mime !== image.mime) return { status: rejected };
  } catch {
    return { status: rejected };
  }
  let directory;
  try {
    directory = await mkdtemp(join(scratchRoot, 'tip-cover-source-'));
    const path = join(directory, sourceVisualSha256);
    await writeFile(path, image.bytes, { flag: 'wx', mode: 0o600 });
    return { status: 'available', directory, path };
  } catch {
    if (directory) await rm(directory, { recursive: true, force: true }).catch(() => {});
    return { status: 'runner_unavailable' };
  }
}
