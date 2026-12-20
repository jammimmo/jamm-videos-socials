import { createHash } from 'node:crypto';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const sha256 = value => createHash('sha256').update(value).digest('hex');

export class TipCoverOidcUnavailableError extends Error {
  constructor() { super('V11 GitHub OIDC temporarily unavailable'); }
}

export function tipSubjectCoverAudience(jobId, attemptToken, header) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || typeof header !== 'string'
    || !header || header.length > 1400 || /[^\x20-\x7E]/u.test(header)) {
    throw new Error('V11 subject cover binding is invalid');
  }
  return `urn:jammimmo:tip-v11:subject-cover:${sha256(JSON.stringify([jobId, attemptToken, sha256(header)]))}`;
}

export async function requestTipSubjectCoverOidc(jobId, attemptToken, header, env, fetchToken) {
  return requestGithubCoverOidc(tipSubjectCoverAudience(jobId, attemptToken, header), env, fetchToken);
}

export async function requestTipSubjectCoverSourceOidc(jobId, attemptToken, sourceVisualSha256, env, fetchToken) {
  if (!UUID.test(jobId) || !UUID.test(attemptToken) || !SHA256.test(sourceVisualSha256)) {
    throw new Error('V11 subject cover source binding is invalid');
  }
  const binding = sha256(JSON.stringify([jobId, attemptToken, sourceVisualSha256]));
  return requestGithubCoverOidc(`urn:jammimmo:tip-v11:subject-cover-source:${binding}`, env, fetchToken);
}

export async function requestGithubCoverOidc(audience, env, fetchToken) {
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
    throw new TipCoverOidcUnavailableError();
  }
  if (response.status === 408 || response.status === 429 || (response.status >= 500 && response.status <= 599)) {
    throw new TipCoverOidcUnavailableError();
  }
  if (response.status !== 200) throw new Error('V11 GitHub OIDC unavailable');
  let body;
  try {
    body = await response.json();
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('V11 GitHub OIDC response invalid');
    throw new TipCoverOidcUnavailableError();
  }
  const value = body?.value;
  if (typeof value !== 'string' || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) {
    throw new Error('V11 GitHub OIDC response invalid');
  }
  return value;
}
