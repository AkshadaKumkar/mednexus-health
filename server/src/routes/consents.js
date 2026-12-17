import { Router } from 'express';
import { z } from 'zod';
import { Consent, Doctor, Patient, User, Hospital, insert, update } from '../db.js';
import { authenticate, requireRole, activeConsent, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify, push } from '../events.js';
import { config } from '../config.js';
import { sha256, isValidHealthId } from '../crypto.js';

const r = Router();
r.use(authenticate);

const plusDays = (d) => new Date(Date.now() + d * 864e5).toISOString();
const plusHours = (h) => new Date(Date.now() + h * 36e5).toISOString();

async function decorate(list) {
  const docs = await Doctor.find({ id: { $in: [...new Set(list.map((c) => c.doctor_id))] } }).lean();
  const users = await User.find({ id: { $in: [...new Set(docs.map((d) => d.user_id))] } }).select('id name').lean();
  const hospitals = await Hospital.find({ id: { $in: [...new Set(list.map((c) => c.hospital_id).filter(Boolean))] } }).lean();
  const patients = await Patient.find({ id: { $in: [...new Set(list.map((c) => c.patient_id))] } }).lean();
  const pUsers = await User.find({ id: { $in: [...new Set(patients.map((p) => p.user_id))] } }).select('id name').lean();
  const userMap = new Map(users.map((u) => [u.id, u]));
  const docMap = new Map(docs.map((d) => [d.id, d]));
  const hospMap = new Map(hospitals.map((h) => [h.id, h]));
  const patMap = new Map(patients.map((p) => [p.id, p]));
  const pUserMap = new Map(pUsers.map((u) => [u.id, u]));
  const now = new Date().toISOString();
  return list.map((c) => {
    const d = docMap.get(c.doctor_id);
    const p = patMap.get(c.patient_id);
    return {
      ...c,
      doctor_name: d ? userMap.get(d.user_id)?.name ?? null : null,
      specialization: d?.specialization ?? null,
      hospital_name: hospMap.get(c.hospital_id)?.name ?? null,
      hospital_city: hospMap.get(c.hospital_id)?.city ?? null,
      patient_name: p ? pUserMap.get(p.user_id)?.name ?? null : null,
      health_id: p?.health_id ?? null,
      effective_status: c.status === 'approved' && c.expires_at && c.expires_at <= now ? 'expired' : c.status,
    };
  });
}

r.get('/', async (req, res) => {
  const u = req.user;
  if (u.role === 'patient') return res.json(await decorate(await Consent.find({ patient_id: u.patient.id }).sort({ id: -1 }).lean()));
  if (u.role === 'doctor') return res.json(await decorate(await Consent.find({ doctor_id: u.doctor.id }).sort({ id: -1 }).lean()));
  throw new HttpError(403, 'Not available for this role');
});

async function patientUser(pid) {
  const p = await Patient.findOne({ id: Number(pid) }).lean();
  if (!p) throw new HttpError(404, 'Patient not found');
  const u = await User.findOne({ id: p.user_id }).select('name').lean();
  return { ...p, name: u?.name ?? null };
}

r.post('/request', requireRole('doctor'), async (req, res) => {
  const { patientId, purpose, days } = z.object({ patientId: z.coerce.number().int(), purpose: z.string().trim().min(3).max(300), days: z.coerce.number().int().min(1).max(365).default(config.consentDefaultDays) }).parse(req.body);
  const p = await patientUser(patientId);
  const doc = req.user.doctor;
  if (await activeConsent(p.id, doc.id)) throw new HttpError(409, 'You already have active access to this patient');
  if (await Consent.findOne({ patient_id: p.id, doctor_id: doc.id, status: 'pending' })) throw new HttpError(409, 'A request is already pending with the patient');
  const id = await insert(Consent, { patient_id: p.id, doctor_id: doc.id, hospital_id: doc.hospital_id, purpose, scope: 'full', requested_days: days });
  await audit(req, 'CONSENT_REQUESTED', { entity: 'consent', entityId: id, patientId: p.id, details: { purpose, days } });
  await notify(p.user_id, { type: 'consent', title: 'Access request', body: `Dr. ${req.user.name} requests access to your records: "${purpose}"`, link: '/patient/consents' });
  res.status(201).json({ id, status: 'pending' });
});

// Patient tells the doctor a one-time code at the desk — instant, in-person consent without the patient needing to open the app.
r.post('/share-code', requireRole('doctor'), async (req, res) => {
  const { healthId, code, days } = z.object({ healthId: z.string().trim(), code: z.string().trim().regex(/^\d{6}$/), days: z.coerce.number().int().min(1).max(90).default(7) }).parse(req.body);
  if (!isValidHealthId(healthId)) throw new HttpError(400, 'Invalid Health ID');
  const p = await Patient.findOne({ health_id: healthId.toUpperCase() }).lean();
  if (!p || !p.share_code || p.share_code !== sha256(code) || new Date(p.share_code_expires) < new Date()) {
    await audit(req, 'SHARE_CODE_FAILED', { patientId: p?.id });
    throw new HttpError(400, 'Invalid or expired share code');
  }
  const doc = req.user.doctor;
  await Consent.updateMany({ patient_id: p.id, doctor_id: doc.id, status: { $in: ['pending', 'approved'] }, emergency: false }, { $set: { status: 'superseded' } });
  await update(Patient, p.id, { share_code: null, share_code_expires: null });
  const id = await insert(Consent, { patient_id: p.id, doctor_id: doc.id, hospital_id: doc.hospital_id, status: 'approved', purpose: 'In-person consultation (share code)', decided_at: plusDays(0), expires_at: plusDays(days) });
  await audit(req, 'CONSENT_GRANTED_SHARE_CODE', { entity: 'consent', entityId: id, patientId: p.id, details: { days } });
  await notify(p.user_id, { type: 'success', title: 'Access granted via share code', body: `Dr. ${req.user.name} can now view your records for ${days} day(s).`, link: '/patient/consents' });
  res.status(201).json({ id, patientId: p.id });
});

// Break-glass: immediate time-boxed access with mandatory justification; patient and emergency contact are alerted and it is flagged for review.
r.post('/emergency', requireRole('doctor'), async (req, res) => {
  const { patientId, reason } = z.object({ patientId: z.coerce.number().int(), reason: z.string().trim().min(10, 'Describe the emergency (min 10 characters)').max(500) }).parse(req.body);
  const p = await patientUser(patientId);
  const doc = req.user.doctor;
  const id = await insert(Consent, { patient_id: p.id, doctor_id: doc.id, hospital_id: doc.hospital_id, status: 'approved', emergency: true, purpose: 'EMERGENCY ACCESS', reason, decided_at: plusDays(0), expires_at: plusHours(config.emergencyHours) });
  await audit(req, 'EMERGENCY_ACCESS', { entity: 'consent', entityId: id, patientId: p.id, emergency: true, details: { reason, hours: config.emergencyHours } });
  await notify(p.user_id, { type: 'emergency', title: 'Emergency access to your records', body: `Dr. ${req.user.name} used emergency access: "${reason}". Access expires in ${config.emergencyHours}h. You can revoke it anytime.`, link: '/patient/consents' });
  const admins = await User.find({ $or: [{ role: 'hospital_admin', hospital_id: doc.hospital_id }, { role: 'super_admin' }] }).select('id role').lean();
  for (const a of admins)
    await notify(a.id, { type: 'emergency', title: 'Break-glass access used', body: `Dr. ${req.user.name} → ${p.name} (${p.health_id}): ${reason}`, link: a.role === 'super_admin' ? '/admin/audit' : '/hospital/audit' });
  res.status(201).json({ id, expires_at: plusHours(config.emergencyHours), emergencyContactAlerted: Boolean(p.emergency_phone) });
});

r.post('/:id/decision', requireRole('patient'), async (req, res) => {
  const { approve, days } = z.object({ approve: z.boolean(), days: z.coerce.number().int().min(1).max(365).optional() }).parse(req.body);
  const c = await Consent.findOne({ id: Number(req.params.id), patient_id: req.user.patient.id }).lean();
  if (!c) throw new HttpError(404, 'Request not found');
  if (c.status !== 'pending') throw new HttpError(409, 'This request was already handled');
  const doctor = await Doctor.findOne({ id: c.doctor_id }).select('user_id').lean();
  const validity = days || c.requested_days || config.consentDefaultDays;
  await update(Consent, c.id, { status: approve ? 'approved' : 'denied', decided_at: new Date().toISOString(), expires_at: approve ? plusDays(validity) : null });
  await audit(req, approve ? 'CONSENT_APPROVED' : 'CONSENT_DENIED', { entity: 'consent', entityId: c.id, patientId: c.patient_id, details: approve ? { days: validity } : undefined });
  await notify(doctor?.user_id, {
    type: approve ? 'success' : 'warning',
    title: approve ? 'Access approved' : 'Access denied',
    body: `${req.user.name} ${approve ? `approved your access for ${validity} day(s)` : 'declined your access request'}.`,
    link: approve ? `/doctor/patients/${c.patient_id}` : '/doctor/patients',
  });
  push(doctor?.user_id, 'consent', { patientId: c.patient_id, status: approve ? 'approved' : 'denied' });
  res.json({ ok: true });
});

r.post('/:id/revoke', requireRole('patient', 'doctor'), async (req, res) => {
  const u = req.user;
  const c = await Consent.findOne({ id: Number(req.params.id) }).lean();
  if (!c || (u.role === 'patient' && c.patient_id !== u.patient.id) || (u.role === 'doctor' && c.doctor_id !== u.doctor.id)) throw new HttpError(404, 'Consent not found');
  if (!['approved', 'pending'].includes(c.status)) throw new HttpError(409, 'Consent is not active');
  const doctor = await Doctor.findOne({ id: c.doctor_id }).select('user_id').lean();
  const patient = await Patient.findOne({ id: c.patient_id }).select('user_id').lean();
  await update(Consent, c.id, { status: 'revoked', decided_at: new Date().toISOString() });
  await audit(req, u.role === 'patient' ? 'CONSENT_REVOKED' : 'CONSENT_RELINQUISHED', { entity: 'consent', entityId: c.id, patientId: c.patient_id });
  const target = u.role === 'patient' ? doctor?.user_id : patient?.user_id;
  await notify(target, { type: 'warning', title: 'Access revoked', body: u.role === 'patient' ? `${u.name} revoked your access to their records.` : `Dr. ${u.name} has released access to your records.` });
  push(doctor?.user_id, 'consent', { patientId: c.patient_id, status: 'revoked' });
  res.json({ ok: true });
});

export default r;
