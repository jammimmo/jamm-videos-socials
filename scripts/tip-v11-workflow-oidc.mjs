import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const sha256 = value => createHash('sha256').update(value).digest('hex');

export class TipWorkflowOidcUnavailableError extends Error {
  constructor() { super('V11 GitHub OIDC temporarily unavailable'); }
}

export function tipWorkflowAudience(jobId, attemptToken, evidenceHeader) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || !evidenceHeader || evidenceHeader.length > 1024) {
    throw new Error('V11 workflow evidence binding is invalid');
  }
  const binding = JSON.stringify([jobId, attemptToken, sha256(evidenceHeader)]);
  return `urn:jammimmo:tip-v11:render:${sha256(binding)}`;
}

export async function requestTipWorkflowOidc(evidenceHeader, env, fetchToken = fetch) {
  const attempt = new URL(env.TIP_UPLOAD_URL).searchParams.get('attempt');
  const audience = tipWorkflowAudience(env.TIP_JOB_ID, attempt, evidenceHeader);
  return requestGithubOidc(audience, env, fetchToken);
}

export const TIP_DESTINATION_MANIFEST_HEADER_LIMIT = 98_304;

export function tipDestinationManifestAudience(jobId, attemptToken, header) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || typeof header !== 'string'
    || header.length > TIP_DESTINATION_MANIFEST_HEADER_LIMIT || !/^[A-Za-z0-9_-]+$/.test(header)) {
    throw new Error('V11 destination manifest binding is invalid');
  }
  return `urn:jammimmo:tip-v11:destination-manifest:${sha256(JSON.stringify([jobId, attemptToken, sha256(header)]))}`;
}

export async function requestTipDestinationManifestOidc(jobId, attemptToken, header, env, fetchToken = fetch) {
  return requestGithubOidc(tipDestinationManifestAudience(jobId, attemptToken, header), env, fetchToken);
}

export function tipSubjectCoverAudience(jobId, attemptToken, header) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || typeof header !== 'string'
    || !header || header.length > 1400 || /[^\x20-\x7E]/u.test(header)) {
    throw new Error('V11 subject cover binding is invalid');
  }
  return `urn:jammimmo:tip-v11:subject-cover:${sha256(JSON.stringify([jobId, attemptToken, sha256(header)]))}`;
}

export async function requestTipSubjectCoverOidc(jobId, attemptToken, header, env, fetchToken) {
  return requestGithubOidc(tipSubjectCoverAudience(jobId, attemptToken, header), env, fetchToken);
}

export async function requestTipSubjectCoverSourceOidc(jobId, attemptToken, sourceVisualSha256, env, fetchToken) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || !SHA256.test(sourceVisualSha256)) {
    throw new Error('V11 subject cover source binding is invalid');
  }
  const binding = sha256(JSON.stringify([jobId, attemptToken, sourceVisualSha256]));
  return requestGithubOidc(`urn:jammimmo:tip-v11:subject-cover-source:${binding}`, env, fetchToken);
}

export function tipNarrationAudience(jobId, attemptToken, wavSha256) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || !SHA256.test(wavSha256)) {
    throw new Error('V11 narration audience is invalid');
  }
  return `urn:jammimmo:tip-v11:narration:${sha256(JSON.stringify([jobId, attemptToken, wavSha256]))}`;
}

export async function requestTipNarrationOidc(jobId, attemptToken, wavSha256, env, fetchToken = fetch) {
  return requestGithubOidc(tipNarrationAudience(jobId, attemptToken, wavSha256), env, fetchToken);
}

export async function requestTipSourceQualificationOidc(jsonBytes, env, fetchToken = fetch) {
  return requestGithubOidc(`urn:jammimmo:tip-v11:machine-source:${sha256(jsonBytes)}`, env, fetchToken);
}

export async function requestTipSourceNarrationOidc(wavSha256, env, fetchToken = fetch) {
  if (!SHA256.test(wavSha256)) throw new Error('V11 source narration digest is invalid');
  return requestGithubOidc(`urn:jammimmo:tip-v11:machine-source-narration:${wavSha256}`, env, fetchToken);
}

export async function requestTipSourceAttemptOidc(jsonBytes, env, fetchToken = fetch) {
  return requestGithubOidc(`urn:jammimmo:tip-v11:machine-source-attempt:${sha256(jsonBytes)}`, env, fetchToken);
}

export async function requestTipSourceCapsuleWriteOidc(body, env, fetchToken = fetch) {
  return requestGithubOidc(`urn:jammimmo:tip-v11:source-failure-capsule-write:${sha256(body)}`, env, fetchToken);
}

export async function requestTipSourceCapsuleReadOidc(jobId, attempt, wavSha256, env, fetchToken = fetch) {
  if (typeof jobId !== 'string' || !UUID.test(jobId) || ![1, 2, 3].includes(attempt)
    || typeof wavSha256 !== 'string' || !SHA256.test(wavSha256)) throw new Error('Invalid source capsule binding');
  const binding = sha256(JSON.stringify([jobId, attempt, wavSha256]));
  return requestGithubOidc(`urn:jammimmo:tip-v11:source-failure-capsule-read:${binding}`, env, fetchToken);
}

async function requestGithubOidc(audience, env, fetchToken) {
  const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  const bearer = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!bearer || url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
    || !url.hostname.endsWith('.actions.githubusercontent.com')) {
    throw new Error('V11 GitHub OIDC unavailable');
  }
  url.searchParams.set('audience', audience);
  let response;
  try {
    response = await fetchToken(url, {
      headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    throw new TipWorkflowOidcUnavailableError();
  }
  if (response.status === 408 || response.status === 429 || (response.status >= 500 && response.status <= 599)) {
    throw new TipWorkflowOidcUnavailableError();
  }
  if (response.status !== 200) throw new Error('V11 GitHub OIDC unavailable');
  let body;
  try {
    body = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('V11 GitHub OIDC response invalid');
    throw new TipWorkflowOidcUnavailableError();
  }
  const value = body?.value;
  if (typeof value !== 'string' || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) {
    throw new Error('V11 GitHub OIDC response invalid');
  }
  return value;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const token = await requestTipWorkflowOidc(readFileSync(0, 'utf8'), process.env);
    // The workflow captures this output for the attempt-bound upload.
    process.stdout.write(token);
  } catch {
    process.stderr.write('V11 workflow attestation unavailable; editorial review required\n');
    process.exitCode = 1;
  }
}
