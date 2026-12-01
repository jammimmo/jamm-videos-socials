import { lstat, realpath, rm } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deliverTipSubjectCover } from './deliver-tip-subject-cover.mjs';
import { readTipDeliveryTarget } from './deliver-tip-video.mjs';
import { readTipCoverFile, renderTipSubjectCoverFromSpec } from './render-tip-subject-cover.mjs';
import { TIP_V11_TEMPLATE } from './tip-v11-contract.mjs';
import { stagePrivateTipCoverSource } from './tip-v11-private-cover-source.mjs';
import { renderEvidence } from './tip-v11-render-evidence.mjs';
import { parseTipSubjectCoverApproval, TIP_SUBJECT_COVER_INPUT } from './tip-v11-subject-cover-input.mjs';

const batch = fileURLToPath(new URL('../out/batch', import.meta.url));
const sha = /^[a-f0-9]{64}$/u;

export async function resolvePreparedTipCoverBrowser(override, expectedSha) {
  if (typeof expectedSha !== 'string' || !sha.test(expectedSha)) throw new Error('Expected a reviewed Chromium SHA-256');
  if (override !== undefined && override !== '') {
    if (typeof override !== 'string' || !isAbsolute(override)) throw new Error('Expected an absolute Chromium executable');
    return override;
  }
  const { ensureBrowser } = await import('@remotion/renderer');
  const discovered = await ensureBrowser({
    logLevel: 'error', onBrowserDownload() { throw new Error('The locked Remotion Chromium was not prepared'); },
  });
  if (discovered.type !== 'local-puppeteer-browser' || !isAbsolute(discovered.path)) throw new Error('Expected cached Remotion Chromium');
  return discovered.path;
}

/** Runs only after the shared private report delivery acknowledges the master. */
export async function deliverOptionalTipSubjectCover({ report, masterSha, spec }, env, {
  request, fetchToken, renderDirectory = batch,
} = {}) {
  if (spec === undefined) {
    if (!env.TIP_SPEC_FILE) return 'not_requested';
    try {
      spec = JSON.parse(await readTipCoverFile(env.TIP_SPEC_FILE, 32 * 1024));
    } catch {
      return 'input_unavailable';
    }
  }
  if (!spec || !Object.hasOwn(spec, 'adviceCover')) return 'not_requested';
  const target = readTipDeliveryTarget(env);
  const approval = parseTipSubjectCoverApproval(spec.adviceCover?.approval);
  if (!target || !approval || spec.template !== TIP_V11_TEMPLATE || spec.id !== `tip-${target.jobId}`) return 'input_rejected';
  if (new URL(env.TIP_CALLBACK_URL).searchParams.get('attempt') !== target.url.searchParams.get('attempt')) return 'input_rejected';

  // The report, exact local manifest and master must corroborate each other.
  let audit;
  try {
    renderEvidence(report, masterSha, { sha: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT });
    audit = JSON.parse(report);
  } catch {
    return 'proof_rejected';
  }
  const sourceMode = env.TIP_COVER_PRIVATE_ATTEMPT_SOURCE || 'false';
  const browserSha256 = env.TIP_COVER_BROWSER_SHA256;
  if ((sourceMode !== 'true' && sourceMode !== 'false')
    || ((sourceMode === 'true' || !approval.coverSha256) && (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN))) {
    return 'runner_unavailable';
  }
  let browserExecutable;
  try {
    browserExecutable = await resolvePreparedTipCoverBrowser(env.TIP_COVER_BROWSER_EXECUTABLE, browserSha256);
  } catch {
    return 'runner_unavailable';
  }
  let visualFile;
  let privateDirectory;
  if (sourceMode === 'true') {
    const staged = await stagePrivateTipCoverSource(target, approval.sourceVisualSha256, env, { request, fetchToken });
    if (staged.status !== 'available') return staged.status;
    visualFile = staged.path;
    privateDirectory = staged.directory;
  } else {
    const root = env.TIP_COVER_ASSET_DIRECTORY ?? '';
    if (!isAbsolute(root)) return 'runner_unavailable';
    try {
      if (await realpath(root) !== resolve(root) || !(await lstat(root)).isDirectory()) return 'runner_unavailable';
      visualFile = join(root, approval.sourceVisualSha256);
      if (!(await lstat(visualFile)).isFile()) return 'visual_unavailable';
    } catch {
      return 'visual_unavailable';
    }
  }

  try {
    let rendered;
    try {
      rendered = await renderTipSubjectCoverFromSpec({ spec: {
        contract: TIP_SUBJECT_COVER_INPUT, job_id: target.jobId, post_id: spec.adviceCover.postId,
        title: spec.title, source_script_sha256: spec.sourceScriptSha256, master_sha256: masterSha,
        render_manifest_sha256: audit.render_manifest_sha256, source_visual_sha256: approval.sourceVisualSha256,
        source_visual_pixels_sha256: approval.sourceVisualPixelsSha256,
      }, visualFile, renderDirectory, browserExecutable, browserSha256 });
    } catch {
      return 'render_unconfirmed';
    }
    return await deliverTipSubjectCover({ ...rendered, approvedCoverSha256: approval.coverSha256 }, env, { request, fetchToken });
  } finally {
    if (privateDirectory) await rm(privateDirectory, { recursive: true, force: true });
  }
}
