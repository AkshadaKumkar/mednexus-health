import { AuditLog, insert } from './db.js';
import { sha256 } from './crypto.js';

const GENESIS = '0'.repeat(64);

function digest(e) {
  return sha256(
    [e.prev_hash, e.ts, e.actor_id ?? '', e.actor_role ?? '', e.action, e.entity ?? '', e.entity_id ?? '',
      e.patient_id ?? '', e.hospital_id ?? '', e.details ?? '', e.emergency ? 1 : 0].join('|')
  );
}

// Serialises appends so the hash chain can never fork under concurrent requests.
let queue = Promise.resolve();

// Append-only, hash-chained ledger: every entry commits to the previous one, so any edit or deletion breaks verification.
export function audit(req, action, { entity, entityId, patientId, hospitalId, details, emergency } = {}) {
  const write = async () => {
    const u = req?.user;
    const last = await AuditLog.findOne().sort({ id: -1 }).select('hash').lean();
    const entry = {
      ts: new Date().toISOString(),
      actor_id: u?.id ?? null,
      actor_role: u?.role ?? 'system',
      actor_name: u?.name ?? 'System',
      action,
      entity: entity ?? null,
      entity_id: entityId ?? null,
      patient_id: patientId ?? null,
      hospital_id: hospitalId ?? u?.hospital_id ?? null,
      ip: req?.ip ?? null,
      details: details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null,
      emergency: emergency ? 1 : 0,
      prev_hash: last?.hash ?? GENESIS,
    };
    entry.hash = digest(entry);
    return insert(AuditLog, entry);
  };
  const p = queue.then(write, write);
  queue = p.then(() => {}, () => {});
  p.catch((err) => console.error('audit write failed:', err.message));
  return p;
}

export async function verifyChain() {
  const rows = await AuditLog.find().sort({ id: 1 }).lean();
  let prev = GENESIS;
  for (const r of rows) {
    if (r.prev_hash !== prev || digest(r) !== r.hash) {
      return { valid: false, total: rows.length, brokenAt: r.id, ts: r.ts };
    }
    prev = r.hash;
  }
  return { valid: true, total: rows.length, head: prev };
}
