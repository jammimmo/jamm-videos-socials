import { postTipDelivery, readTipDeliveryTarget } from './deliver-tip-video.mjs';
import { readSealedTipSubjectCover } from './render-tip-subject-cover.mjs';
import { requestTipSubjectCoverOidc, TipWorkflowOidcUnavailableError } from './tip-v11-workflow-oidc.mjs';

// Called after the private master report is attached. The caller selects the
// authorization mode and explicitly provides the local or hosted transport.
export async function deliverTipSubjectCover({ cover, receiptBytes, approvedCoverSha256 }, env, transport) {
  const target = readTipDeliveryTarget(env);
  if (!target || typeof transport?.request !== 'function' || !Buffer.isBuffer(cover)) return 'rejected';
  const sealed = readSealedTipSubjectCover(cover, receiptBytes);
  if (!sealed || sealed.receipt.job_id !== target.jobId) return 'rejected';
  const body = Buffer.from(cover);
  const { receipt, header } = sealed;
  const attempt = target.url.searchParams.get('attempt');
  let oidc;
  if (approvedCoverSha256 !== undefined) {
    if (receipt.cover_sha256 !== approvedCoverSha256) return 'rejected';
  } else {
    if (typeof transport.fetchToken !== 'function') return 'rejected';
    try {
      oidc = await requestTipSubjectCoverOidc(target.jobId, attempt, header, env, transport.fetchToken);
    } catch (error) {
      return error instanceof TipWorkflowOidcUnavailableError ? 'temporarily_unavailable' : 'rejected';
    }
  }
  target.url.pathname = '/api/tour/callback';
  target.url.searchParams.set('action', 'tip-v11-cover');
  const headers = {
    Authorization: `Bearer ${target.token}`, 'Content-Type': receipt.mime, 'Content-Length': String(body.length),
    'X-Job-Id': target.jobId, 'X-Tip-Cover-Receipt': header, ...(oidc && { 'X-Tip-Workflow-OIDC': oidc }),
  };
  const result = await postTipDelivery(target.url, { headers, body, timeout: 10_000 },
    reply => reply?.ok === true && reply.jobId === target.jobId && reply.postId === receipt.post_id
      && reply.sha256 === receipt.cover_sha256 && reply.stored === true,
    { request: transport.request, sleep: transport.sleep, now: transport.now });
  return result === 'confirmed' ? 'stored' : result;
}
