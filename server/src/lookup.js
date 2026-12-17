import { Patient } from './db.js';
import { isValidHealthId } from './crypto.js';
import { HttpError } from './auth.js';

// Resolve a scanned QR (card link / token) or a typed Health ID to a patient row id.
export async function resolvePatientId(qRaw) {
  const q = String(qRaw || '').trim();
  if (!q) throw new HttpError(400, 'Enter a Health ID or scan a patient card');
  const tokenMatch = q.match(/\/scan\/([A-Za-z0-9_-]+)/);
  let p;
  if (tokenMatch) p = await Patient.findOne({ qr_token: tokenMatch[1] }).select('id').lean();
  else if (/^MNX-/i.test(q)) {
    if (!isValidHealthId(q)) throw new HttpError(400, 'Health ID checksum failed — please re-check the number');
    p = await Patient.findOne({ health_id: q.toUpperCase() }).select('id').lean();
  } else p = await Patient.findOne({ qr_token: q }).select('id').lean();
  if (!p) throw new HttpError(404, 'No patient found for this Health ID / card');
  return p.id;
}