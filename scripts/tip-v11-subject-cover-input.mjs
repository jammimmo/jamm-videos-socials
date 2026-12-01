import { createHash } from 'node:crypto';

export const TIP_SUBJECT_COVER_INPUT = 'tip-v11-subject-cover-input-v1';
const digest = /^[a-f0-9]{64}$/u;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
const commit = /^[a-f0-9]{40}$/u;

export function tipCoverAttemptSha256(attempt) {
  return typeof attempt === 'string' && uuid.test(attempt) ? createHash('sha256').update(attempt).digest('hex') : null;
}

export function parseTipSubjectCoverApproval(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.contract !== TIP_SUBJECT_COVER_INPUT) return null;
  const keys = ['contract', 'sourceVisualSha256', 'sourceVisualPixelsSha256'];
  if (Object.hasOwn(value, 'coverSha256')) keys.push('coverSha256');
  if (Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))
    || keys.slice(1).some(key => typeof value[key] !== 'string' || !digest.test(value[key]))) return null;
  return Object.fromEntries(keys.map(key => [key, value[key]]));
}

export function parseTipCoverDispatchInput(value, { jobId, attempt, rendererSha }) {
  const attemptSha256 = tipCoverAttemptSha256(attempt);
  const keys = ['approval', 'jobId', 'postId', 'title', 'sourceScriptSha256', 'rendererSha', 'attemptSha256'];
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length
    || !keys.every(key => Object.hasOwn(value, key))
    || !uuid.test(jobId ?? '') || value.jobId !== jobId || typeof value.postId !== 'string' || !uuid.test(value.postId)
    || !commit.test(rendererSha ?? '') || value.rendererSha !== rendererSha
    || !attemptSha256 || value.attemptSha256 !== attemptSha256
    || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 40
    || typeof value.sourceScriptSha256 !== 'string' || !digest.test(value.sourceScriptSha256)) return null;
  const approval = parseTipSubjectCoverApproval(value.approval);
  if (!approval) return null;
  return { jobId, postId: value.postId, title: value.title, sourceScriptSha256: value.sourceScriptSha256,
    rendererSha, attemptSha256, approval };
}
