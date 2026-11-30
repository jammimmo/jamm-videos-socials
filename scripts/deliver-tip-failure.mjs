import { pathToFileURL } from 'node:url';
import { postTipDelivery, readTipDeliveryTarget } from './deliver-tip-video.mjs';
import { readTipAuditFailure, serializeTipAuditFailure } from './tip-render-failure-diagnostic.mjs';

const FAILURE_TIMEOUT_MS = 12_000;
const AUDIT_REASON = /^V11 technical delivery proof failed \((render_audit_[a-z_]+)\); GitHub run ([1-9]\d{0,19})$/;

export async function deliverTipFailure(reason, env, transport, diagnostic) {
  if (typeof reason !== 'string' || !/^[\x20-\x7e]{1,1000}$/.test(reason) || !reason.trim()) return 'rejected';
  const target = readTipDeliveryTarget(env);
  if (!target) return 'rejected';
  const { jobId, token, url } = target;
  url.searchParams.set('status', 'failed');
  const headers = { Authorization: `Bearer ${token}`, 'X-Job-Id': jobId, 'X-Error': reason };
  const auditReason = AUDIT_REASON.exec(reason);
  const packet = auditReason && serializeTipAuditFailure(diagnostic);
  if (packet && (diagnostic.code === auditReason[1]
    || (auditReason[1] === 'render_audit_rejected' && diagnostic.code.endsWith('_rejected')))) {
    headers['X-Error'] = `V11 technical delivery proof failed (${diagnostic.code}); GitHub run ${auditReason[2]}`;
    headers['X-Video-Diagnostic'] = packet;
  }
  const result = await postTipDelivery(url, { headers, timeout: FAILURE_TIMEOUT_MS },
    receipt => receipt?.ok === true && receipt.jobId === jobId && receipt.status === 'failed', transport);
  return result === 'confirmed' ? 'recorded' : result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  let result = 'rejected';
  try {
    const diagnostic = await readTipAuditFailure(process.argv[3]);
    result = await deliverTipFailure(process.argv[2], process.env, undefined, diagnostic);
  } catch {
    // Keep credentials, the callback URL and response content private.
  }
  if (result === 'recorded') {
    process.stdout.write('Tip failure recorded\n');
  } else {
    process.stderr.write(result === 'temporarily_unavailable' ? 'Tip failure report temporarily unavailable\n' : 'Tip failure report rejected\n');
    process.exitCode = result === 'temporarily_unavailable' ? 75 : 1;
  }
}
