import { appendFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { materializeDispatchedTip } from './materialize-dispatched-tip.mjs';
import { readTipCoverFile } from './render-tip-subject-cover.mjs';
import { TIP_V11_TEMPLATE } from './tip-v11-contract.mjs';
import { parseTipCoverDispatchInput, tipCoverAttemptSha256 } from './tip-v11-subject-cover-input.mjs';
import { registeredTipPhoto } from './tip-v11-registered-photo.mjs';

export function materializeTipCoverInput(payload, { jobId, rendererSha }) {
  if (!payload?.evidence || !Object.hasOwn(payload.evidence, 'adviceCover')) return { status: 'not_requested' };
  try {
    const dispatch = materializeDispatchedTip(payload, { rendererSha });
    if (!dispatch.strictDelivery || dispatch.spec.template !== TIP_V11_TEMPLATE || dispatch.jobId !== jobId) {
      return { status: 'input_rejected' };
    }
    const attempt = new URL(dispatch.uploadUrl).searchParams.get('attempt');
    const input = parseTipCoverDispatchInput({
      approval: payload.evidence.adviceCover, jobId: dispatch.jobId, postId: payload.job.postId.toLowerCase(),
      title: dispatch.spec.title, sourceScriptSha256: dispatch.spec.sourceScriptSha256,
      rendererSha, attemptSha256: tipCoverAttemptSha256(attempt),
    }, { jobId, attempt, rendererSha });
    if (!input) return { status: 'input_rejected' };
    registeredTipPhoto(input.title, input.approval.sourceVisualSha256);
    return { status: 'prepared', input };
  } catch {
    return { status: 'input_rejected' };
  }
}

export async function stageTipCoverInput(env) {
  if (!env.GITHUB_EVENT_PATH || !env.GITHUB_ENV || !isAbsolute(env.RUNNER_TEMP ?? '')
    || /[\r\n]/u.test(env.RUNNER_TEMP)) return 'input_unavailable';
  const event = JSON.parse(await readTipCoverFile(env.GITHUB_EVENT_PATH, 256 * 1024));
  const { status, input } = materializeTipCoverInput(event.client_payload, {
    jobId: env.TIP_JOB_ID, rendererSha: env.GITHUB_SHA,
  });
  if (!input) return status;
  const directory = await mkdtemp(join(env.RUNNER_TEMP, 'tip-cover-input-'));
  try {
    const path = join(directory, 'approved.json');
    await writeFile(path, `${JSON.stringify(input)}\n`, { mode: 0o600, flag: 'wx' });
    await appendFile(env.GITHUB_ENV, `TIP_COVER_INPUT_FILE=${path}\n`);
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
  return status;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const status = await stageTipCoverInput(process.env).catch(() => 'input_unavailable');
  if (status !== 'not_requested') process.stdout.write(`V11 subject cover input ${status}\n`);
}
