import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { TIP_DELIVERY_ORIGIN } from './tip-v11-reviewed-narration.mjs';
import { requestTipRequalificationOidc } from './requalification-workflow-oidc.mjs';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const HASH = /^[a-f0-9]{64}$/;
const digest = body => createHash('sha256').update(body).digest('hex');
const limits = { context: 2048, media: 50 * 1024 * 1024, report: 1024 * 1024, narration: 6 * 1024 * 1024 };
const required = ['contract','jobId','originalReportSha256','mediaSha256','originalRunId',
  'originalRunAttempt','originalRendererSha','narrationSha256'];

function keysExactly(obj, keys) {
  return obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
}

export function verifiedContext(context, id) {
  if (!keysExactly(context, required) || context.contract !== 'tip-v11-existing-master-context-v1' ||
      context.jobId !== id || !['originalReportSha256','mediaSha256','narrationSha256'].every(
        field => typeof context[field] === 'string' && HASH.test(context[field])) ||
      !['originalRunId', 'originalRunAttempt'].every(field => typeof context[field] === 'string' &&
        /^[1-9][0-9]{0,19}$/.test(context[field])) ||
      typeof context.originalRendererSha !== 'string' || !/^[a-f0-9]{40}$/.test(context.originalRendererSha))
    throw Error('Invalid original release binding');
  return context;
}

async function boundedBody(response, max) {
  if (!response.body || Number(response.headers.get('content-length')) > max)
    throw Error('Unavailable or oversized response');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) { await reader.cancel(); throw Error('Oversized input'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!size) throw Error('Empty input');
  return Buffer.concat(chunks, size);
}

const refusalReasons = new Map([
  [409, ['report_binding_mismatch']],
  [422, ['report_binding_mismatch', 'sealed_measurement_mismatch', 'invalid_proof', 'technical_report_invalid']],
  [503, ['dependency_unavailable']],
]);
const mediaChecks = ['audio', 'captions', 'branding'];

async function proofRefusalDetail(response) {
  const allowed = refusalReasons.get(response.status);
  if (!allowed || response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') return '';
  try {
    const bytes = await boundedBody(response, 256);
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (keysExactly(data, ['reason']) && allowed.includes(data.reason)) return data.reason;
    if (response.status !== 422 || !keysExactly(data, ['reason', 'checks']) || data.reason !== 'final_media_inconclusive'
      || !Array.isArray(data.checks)) return '';
    const checks = mediaChecks.filter(check => data.checks.includes(check));
    if (!checks.length || checks.length !== data.checks.length || !checks.every((check, index) => check === data.checks[index])) return '';
    return `final_media_inconclusive (${checks.join(', ')})`;
  } catch {
    return '';
  }
}

// Instances are created only for actual HTTP responses with a closed diagnostic.
class WorkerProofRefusal extends Error {}

function runOffline(directory, env) {
  const safe = { PATH: env.PATH, LANG: 'C.UTF-8', HOME: directory, TMPDIR: directory,
    PYTHONDONTWRITEBYTECODE:'1', PYTHONNOUSERSITE:'1', OMP_NUM_THREADS:'1' };
  const result = spawnSync('python3', ['scripts/requalify_existing_tip.py',directory],
    {env: safe, timeout: 8 * 60_000, stdio:['ignore','ignore','pipe'], maxBuffer: 4 * 1024});
  if (result.status !== 0) {
    // Allow-list operational reasons; never reflect content or a provider response into logs.
    const reason = String(result.stderr ?? '').trim();
    const allowed = ['Original decoder and speech fingerprint differ','Source effects differ','Independently reconstructed source mix differs',
      'Media failed independent audio preservation','Incomplete original frame plan','Original contact frames could not be verified'];
    throw Error(allowed.includes(reason) ? reason : 'Existing master measurement unavailable');
  }
}

export async function requalify(event, env, { request = fetch, oidc = requestTipRequalificationOidc, measure = runOffline } = {}) {
  const id = event?.client_payload?.jobId;
  if (env.GITHUB_EVENT_NAME !== 'repository_dispatch' || env.GITHUB_REPOSITORY !== 'jammimmo/jamm-videos-socials' ||
      env.GITHUB_REF !== 'refs/heads/main' || event?.action !== 'requalify_existing_social_tip' ||
      !keysExactly(event.client_payload,['jobId']) || typeof id !== 'string' || !UUID.test(id)) throw Error('Invalid requalification dispatch');
  const endpoint = TIP_DELIVERY_ORIGIN + '/internal/social/advice/requalify/' + id + '/';
  const directory = await mkdtemp(join(env.RUNNER_TEMP,'jamm-tip-requalify-'));
  try {
    let context;
    for (const [part, limit] of Object.entries(limits)) {
      const token = await oidc(id, part, null, env);
      const response = await request(endpoint + part, { headers:{Authorization:'Bearer ' + token},
        signal:AbortSignal.timeout(60_000), redirect:'error' });
      if (response.status !== 200) throw Error('Unavailable or oversized response');
      const bytes = await boundedBody(response, limit);
      if (part === 'context') context = verifiedContext(JSON.parse(bytes),id);
      else if (digest(bytes) !== context[{media:'mediaSha256',report:'originalReportSha256',narration:'narrationSha256'}[part]])
        throw Error('Input differs from authorized context');
      await writeFile(join(directory,part),bytes,{flag:'wx',mode:0o600});
    }
    await measure(directory,env);
    const measurements = JSON.parse(await readFile(join(directory,'measurements'),'utf8'));
    if (!keysExactly(measurements,['audio_preservation','final_brand_cta_visibility']) ||
        Object.values(measurements).some(control => control?.status !== 'matched')) throw Error('Incomplete requalification');
    const body = JSON.stringify({...context, contract:'tip-v11-existing-master-proof-v1', ...measurements});
    if (Buffer.byteLength(body)>64*1024) throw Error('Oversized proof');
    const token = await oidc(id, 'proof', digest(body), env);
    const result = await request(endpoint+'proof', {method:'POST', body, redirect:'error', signal:AbortSignal.timeout(30_000),
      headers: {Authorization:'Bearer '+token,'content-type':'application/json'}});
    if (result.status !== 200) {
      const detail = await proofRefusalDetail(result);
      throw new WorkerProofRefusal(`Worker did not accept the supplementary proof (HTTP ${result.status})${detail ? ' — ' + detail : ''}`);
    }
  } finally { await rm(directory,{recursive:true,force:true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const bytes = await readFile(process.env.GITHUB_EVENT_PATH);
    if (bytes.length > 100_000) throw Error('Oversized event');
    await requalify(JSON.parse(bytes),process.env);
    console.log('Estate Flow accepted the supplementary evidence for the unchanged master.');
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const reason = error instanceof WorkerProofRefusal || /^(?:Existing master measurement unavailable|Original decoder and speech fingerprint differ|Source effects differ|Independently reconstructed source mix differs|Media failed independent audio preservation|Incomplete original frame plan|Original contact frames could not be verified)$/.test(message) ? message : 'Sealed inputs, authorization or proof unavailable';
    console.error(reason); process.exitCode = 1;
  }
}
