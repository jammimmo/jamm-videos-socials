// Supplementary inspection has its own workflow identity. Keep the static
// resources and the signed inventory of the original V11 renderer intact.
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA256 = /^[a-f0-9]{64}$/;

export function requestTipRequalificationOidc(jobId, part, digest, env, fetchToken = fetch) {
  if (typeof jobId !== 'string' || !UUID.test(jobId)) throw Error('Invalid requalification job');
  if (part === 'proof' && typeof digest === 'string' && SHA256.test(digest))
    return requestGithubOidc(`urn:jammimmo:tip-v11:requalification-proof:${digest}`, env, fetchToken);
  if (['context','media','report','narration'].includes(part) && digest === null)
    return requestGithubOidc(`urn:jammimmo:tip-v11:requalification-input:${jobId}:${part}`, env, fetchToken);
  throw Error('Invalid requalification audience');
}

async function requestGithubOidc(audience, env, fetchToken) {
  const url = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  const bearer = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!bearer || url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
    || !url.hostname.endsWith('.actions.githubusercontent.com')) {
    throw new Error('V11 GitHub OIDC unavailable');
  }
  url.searchParams.set('audience', audience);
  const response = await fetchToken(url, {
    headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  });
  if (response.status !== 200) throw new Error('V11 GitHub OIDC unavailable');
  const { value } = await response.json();
  if (typeof value !== 'string' || value.length > 8192 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) {
    throw new Error('V11 GitHub OIDC response invalid');
  }
  return value;
}
