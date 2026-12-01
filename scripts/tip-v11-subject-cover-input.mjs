export const TIP_SUBJECT_COVER_INPUT = 'tip-v11-subject-cover-input-v1';
const digest = /^[a-f0-9]{64}$/u;

export function parseTipSubjectCoverApproval(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.contract !== TIP_SUBJECT_COVER_INPUT) return null;
  const keys = ['contract', 'sourceVisualSha256', 'sourceVisualPixelsSha256'];
  if (Object.hasOwn(value, 'coverSha256')) keys.push('coverSha256');
  if (Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))
    || keys.slice(1).some(key => typeof value[key] !== 'string' || !digest.test(value[key]))) return null;
  return Object.fromEntries(keys.map(key => [key, value[key]]));
}
