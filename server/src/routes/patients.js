import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import {
  Patient, User, Doctor, Condition, Allergy, Medication, Immunization, Procedure, Lab,
  Encounter, Document, AuditLog, Hospital, Consent, TestRequest, Blob, Appointment, Assignment, insert, update,
} from '../db.js';
import { authenticate, requireRole, assertClinicalAccess, getPatientOr404, activeConsent, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { buildContext, summarize, chat, checkDrug, ageOf } from '../ai.js';
import { patientBundle } from '../fhir.js';
import { encrypt, decrypt, sha256, randomToken, isValidHealthId } from '../crypto.js';
import { writeEncryptedBlob, readEncryptedBlob } from '../files.js';
import { loadUsers, loadHospitals, loadDoctors, loadLabs, encountersWithNames, documentsWithNames } from '../store.js';

const r = Router();
r.use(authenticate);

const WRITE_ROLES = ['doctor', 'hospital_admin', 'patient'];
const isClinicianRole = (role) => role === 'doctor' || role === 'hospital_admin';
const clinicianLabel = (user) => (user.role === 'doctor' ? `Dr. ${user.name}` : user.name);

const str = (max = 500) => z.string().trim().max(max).optional().nullable().or(z.literal('').transform(() => null));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional().nullable().or(z.literal('').transform(() => null));
const num = z.coerce.number().optional().nullable().or(z.literal('').transform(() => null));

const ITEM_SCHEMAS = {
  conditions: z.object({ name: z.string().trim().min(2).max(150), icd_code: str(20), status: z.enum(['active', 'resolved']).default('active'), chronic: z.coerce.boolean().default(false), onset_date: date, notes: str() }),
  allergies: z.object({ substance: z.string().trim().min(2).max(100), reaction: str(200), severity: z.enum(['mild', 'moderate', 'severe']).default('moderate') }),
  medications: z.object({ name: z.string().trim().min(2).max(120), dosage: str(60), frequency: str(60), duration: str(60), route: str(40), instructions: str(300), status: z.enum(['active', 'completed', 'stopped']).default('active'), start_date: date, end_date: date }),
  immunizations: z.object({ vaccine: z.string().trim().min(2).max(120), date, dose: str(40), notes: str() }),
  procedures: z.object({ name: z.string().trim().min(2).max(150), date, notes: str() }),
  labs: z.object({ test_name: z.string().trim().min(1).max(100), value: num, value_text: str(100), unit: str(30), ref_low: num, ref_high: num, flag: z.enum(['normal', 'low', 'high', 'critical']).optional(), date }),
};
const PATIENT_ADDABLE = new Set(['conditions', 'allergies', 'immunizations', 'procedures', 'medications']);

const ITEM_MODELS = {
  conditions: Condition, allergies: Allergy, medications: Medication,
  immunizations: Immunization, procedures: Procedure, labs: Lab,
};
const ITEM_ORDER = {
  conditions: { status: 1, onset_date: -1 },
  allergies: { id: -1 },
  medications: { status: 1, start_date: -1 },
  immunizations: { date: -1 },
  procedures: { date: -1 },
  labs: { date: -1, id: -1 },
};

function labFlag(l) {
  if (l.flag) return l.flag;
  if (l.value == null) return 'normal';
  if (l.ref_low != null && l.value < l.ref_low) return 'low';
  if (l.ref_high != null && l.value > l.ref_high) return 'high';
  return 'normal';
}

async function itemsWithMeta(table, patientId) {
  const rows = await ITEM_MODELS[table].find({ patient_id: patientId }).sort(ITEM_ORDER[table]).lean();
  const users = await loadUsers([...new Set(rows.map((x) => x.added_by).filter(Boolean))]);
  const hospitals = await loadHospitals([...new Set(rows.map((x) => x.hospital_id).filter(Boolean))]);
  return rows.map((x) => ({
    ...x,
    added_by_name: users.get(x.added_by)?.name ?? null,
    added_by_role: users.get(x.added_by)?.role ?? null,
    hospital_name: hospitals.get(x.hospital_id)?.name ?? null,
  }));
}

async function logView(req, patientId, mode) {
  const recent = await AuditLog.findOne({
    actor_id: req.user.id, patient_id: patientId, action: 'RECORD_VIEWED',
    ts: { $gt: new Date(Date.now() - 10 * 60 * 1000).toISOString() },
  }).lean();
  if (!recent) await audit(req, 'RECORD_VIEWED', { entity: 'patient', entityId: patientId, patientId, emergency: mode === 'emergency', details: { mode } });
}

function patientIdParam(req) {
  const id = Number(req.params.id === 'me' ? req.user.patient?.id : req.params.id);
  if (!id) throw new HttpError(400, 'Invalid patient');
  return id;
}

// ---------- Patient self-service ----------
r.get('/me', requireRole('patient'), async (req, res) => {
  res.json(await getPatientOr404(req.user.patient.id));
});

const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/).optional(),
  photo: z
    .string()
    .max(600000)
    .regex(/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/, 'Photo must be a PNG, JPEG or WebP image')
    .optional()
    .nullable()
    .or(z.literal('').transform(() => null)),
  blood_group: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional().nullable(),
  address: str(300), city: str(80), state: str(80),
  height_cm: num, weight_kg: num,
  emergency_name: str(100), emergency_phone: str(20), emergency_relation: str(50),
  organ_donor: z.coerce.boolean().optional(),
  emergency_public: z.coerce.boolean().optional(),
});

r.put('/me', requireRole('patient'), async (req, res) => {
  const { name, phone, ...p } = profileSchema.parse(req.body);
  await update(User, req.user.id, { name, phone });
  await update(Patient, req.user.patient.id, p);
  await audit(req, 'PROFILE_UPDATED', { entity: 'patient', entityId: req.user.patient.id, patientId: req.user.patient.id });
  res.json(await getPatientOr404(req.user.patient.id));
});

r.post('/me/share-code', requireRole('patient'), async (req, res) => {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expires = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  await update(Patient, req.user.patient.id, { share_code: sha256(code), share_code_expires: expires });
  await audit(req, 'SHARE_CODE_GENERATED', { patientId: req.user.patient.id });
  res.json({ code, expires });
});

r.post('/me/regenerate-qr', requireRole('patient'), async (req, res) => {
  const token = randomToken();
  await update(Patient, req.user.patient.id, { qr_token: token });
  await audit(req, 'HEALTH_CARD_REISSUED', { patientId: req.user.patient.id });
  res.json({ qr_token: token });
});

// ---------- Lookup by Health ID / QR (doctor, hospital desk & diagnostic lab) ----------
r.get('/lookup', requireRole('doctor', 'hospital_admin', 'lab'), async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) throw new HttpError(400, 'Enter a Health ID or scan a QR code');
  const tokenMatch = q.match(/\/scan\/([A-Za-z0-9_-]+)/);
  let p;
  if (tokenMatch) p = await Patient.findOne({ qr_token: tokenMatch[1] }).select('id').lean();
  else if (/^MNX-/i.test(q)) {
    if (!isValidHealthId(q)) throw new HttpError(400, 'Health ID checksum failed — please re-check the number');
    p = await Patient.findOne({ health_id: q.toUpperCase() }).select('id').lean();
  } else p = await Patient.findOne({ qr_token: q }).select('id').lean();
  if (!p) throw new HttpError(404, 'No patient found for this Health ID / card');
  const full = await getPatientOr404(p.id);
  await audit(req, 'PATIENT_LOOKUP', { entity: 'patient', entityId: p.id, patientId: p.id });
  const out = { id: full.id, name: full.name, health_id: full.health_id, age: ageOf(full.dob), gender: full.gender, blood_group: full.blood_group, city: full.city, photo: full.photo ?? null };
  if (req.user.role === 'doctor') {
    out.consent = (await activeConsent(p.id, req.user.doctor.id)) || null;
    const pending = await Consent.findOne({ patient_id: p.id, doctor_id: req.user.doctor.id, status: 'pending' }).select('id requested_at').lean();
    out.pending = pending || null;
  } else if (req.user.role === 'lab') {
    // Labs only need identity to attach a report — no clinical history, no contact details.
    const mine = await Document.countDocuments({ patient_id: p.id, lab_id: req.user.lab_id }).catch(() => 0);
    out.lab_reports = mine;
  } else {
    out.phone = full.phone;
    out.email = full.email;
  }
  res.json(out);
});

// ---------- Clinical record ----------
r.get('/:id/record', async (req, res) => {
  const pid = patientIdParam(req);
  const access = await assertClinicalAccess(req, pid);
  const p = await getPatientOr404(pid);
  await logView(req, pid, access.mode);
  const [conditions, allergies, medications, immunizations, procedures, labs, encounters, documents, testRequests] = await Promise.all([
    itemsWithMeta('conditions', pid),
    itemsWithMeta('allergies', pid),
    itemsWithMeta('medications', pid),
    itemsWithMeta('immunizations', pid),
    itemsWithMeta('procedures', pid),
    itemsWithMeta('labs', pid),
    encountersWithNames(await Encounter.find({ patient_id: pid }).sort({ date: -1, id: -1 }).lean()),
    documentsWithNames(await Document.find({ patient_id: pid }).sort({ created_at: -1 }).lean()),
    TestRequest.find({ patient_id: pid }).sort({ id: -1 }).limit(50).lean(),
  ]);
  const requestDoctors = await loadDoctors([...new Set(testRequests.map((t) => t.doctor_id).filter(Boolean))]);
  const requestLabs = await loadLabs([...new Set(testRequests.map((t) => t.lab_id).filter(Boolean))]);
  res.json({
    access: { mode: access.mode, expires_at: access.consent?.expires_at ?? null },
    patient: { ...p, age: ageOf(p.dob), share_code: undefined, share_code_expires: undefined, qr_token: req.user.role === 'patient' ? p.qr_token : undefined },
    conditions, allergies, medications, immunizations, procedures, labs, encounters, documents,
    test_requests: testRequests.map((t) => ({
      ...t,
      doctor_name: requestDoctors.get(t.doctor_id)?.name ?? null,
      doctor_specialization: requestDoctors.get(t.doctor_id)?.specialization ?? null,
      lab_name: requestLabs.get(t.lab_id)?.name ?? null,
    })),
  });
});

r.get('/:id/summary', async (req, res) => {
  const pid = patientIdParam(req);
  const access = await assertClinicalAccess(req, pid);
  const s = await summarize(await buildContext(pid));
  await audit(req, 'AI_SUMMARY_GENERATED', { patientId: pid, emergency: access.mode === 'emergency', details: { engine: s.engine } });
  res.json(s);
});

r.post('/:id/chat', async (req, res) => {
  const pid = patientIdParam(req);
  if (!['doctor', 'hospital_admin', 'patient'].includes(req.user.role)) throw new HttpError(403, 'Clinical copilot is available to doctors, hospitals and patients only');
  await assertClinicalAccess(req, pid);
  const { message, history } = z.object({ message: z.string().trim().min(1).max(2000), history: z.array(z.object({ role: z.string(), content: z.string() })).max(20).default([]) }).parse(req.body);
  res.json(await chat({ ctx: await buildContext(pid), message, history, role: req.user.role === 'patient' ? 'patient' : 'doctor' }));
});

r.post('/:id/check-drug', requireRole('doctor', 'hospital_admin'), async (req, res) => {
  const pid = patientIdParam(req);
  await assertClinicalAccess(req, pid);
  const { name } = z.object({ name: z.string().trim().min(2).max(120) }).parse(req.body);
  res.json({ alerts: checkDrug(await buildContext(pid), name) });
});

r.get('/:id/fhir', async (req, res) => {
  const pid = patientIdParam(req);
  const access = await assertClinicalAccess(req, pid);
  await audit(req, 'FHIR_EXPORTED', { patientId: pid, emergency: access.mode === 'emergency' });
  const bundle = await patientBundle(pid);
  res.setHeader('Content-Type', 'application/fhir+json');
  res.setHeader('Content-Disposition', `attachment; filename="${bundle.entry[0].resource.id}-fhir-bundle.json"`);
  res.send(JSON.stringify(bundle, null, 2));
});

r.get('/:id/access-log', async (req, res) => {
  const pid = patientIdParam(req);
  if (req.user.role !== 'patient' || req.user.patient.id !== pid) throw new HttpError(403, 'Only the patient can view their access history');
  const rows = await AuditLog.find({ patient_id: pid }).sort({ id: -1 }).limit(300).lean();
  const hospitals = await loadHospitals([...new Set(rows.map((a) => a.hospital_id).filter(Boolean))]);
  res.json(rows.map((a) => ({
    id: a.id, ts: a.ts, actor_name: a.actor_name, actor_role: a.actor_role, action: a.action,
    emergency: a.emergency, details: a.details, hash: a.hash, hospital_name: hospitals.get(a.hospital_id)?.name ?? null,
  })));
});

// ---------- History items (with provenance: who / where / verified) ----------
r.post('/:id/items/:type', async (req, res) => {
  const pid = patientIdParam(req);
  const schema = ITEM_SCHEMAS[req.params.type];
  if (!schema) throw new HttpError(404, 'Unknown record type');
  if (!WRITE_ROLES.includes(req.user.role)) throw new HttpError(403, 'Only patients and clinicians can add record entries');
  const access = await assertClinicalAccess(req, pid);
  const isPatient = req.user.role === 'patient';
  if (isPatient && !PATIENT_ADDABLE.has(req.params.type)) throw new HttpError(403, 'Only clinicians can add this record type');
  const data = schema.parse(req.body);
  if (req.params.type === 'labs') data.flag = labFlag(data);
  const id = await insert(ITEM_MODELS[req.params.type], { ...data, patient_id: pid, added_by: req.user.id, hospital_id: req.user.hospital_id ?? req.user.doctor?.hospital_id ?? null, verified: !isPatient });
  await audit(req, 'RECORD_ADDED', { entity: req.params.type, entityId: id, patientId: pid, emergency: access.mode === 'emergency', details: data });
  if (!isPatient) await notifyPatient(pid, 'New entry in your health record', `${clinicianLabel(req.user)} added ${req.params.type.replace(/s$/, '')} to your record.`);
  res.status(201).json({ id });
});

r.patch('/:id/items/:type/:itemId', async (req, res) => {
  const pid = patientIdParam(req);
  const schema = ITEM_SCHEMAS[req.params.type];
  if (!schema) throw new HttpError(404, 'Unknown record type');
  if (!WRITE_ROLES.includes(req.user.role)) throw new HttpError(403, 'Only patients and clinicians can change record entries');
  const access = await assertClinicalAccess(req, pid);
  const item = await ITEM_MODELS[req.params.type].findOne({ id: Number(req.params.itemId), patient_id: pid }).lean();
  if (!item) throw new HttpError(404, 'Record not found');
  const isPatient = req.user.role === 'patient';
  if (isPatient && (item.verified || item.added_by !== req.user.id)) throw new HttpError(403, 'Clinician-verified entries can only be changed by a doctor');
  const { verify, ...rest } = req.body || {};
  const data = schema.partial().parse(rest);
  if (!isPatient && verify) data.verified = true;
  await update(ITEM_MODELS[req.params.type], item.id, data);
  await audit(req, verify ? 'RECORD_VERIFIED' : 'RECORD_UPDATED', { entity: req.params.type, entityId: item.id, patientId: pid, emergency: access.mode === 'emergency', details: { before: item, changes: data } });
  res.json({ ok: true });
});

r.delete('/:id/items/:type/:itemId', async (req, res) => {
  const pid = patientIdParam(req);
  if (!ITEM_SCHEMAS[req.params.type]) throw new HttpError(404, 'Unknown record type');
  if (!WRITE_ROLES.includes(req.user.role)) throw new HttpError(403, 'Only patients and clinicians can delete record entries');
  await assertClinicalAccess(req, pid);
  const item = await ITEM_MODELS[req.params.type].findOne({ id: Number(req.params.itemId), patient_id: pid }).lean();
  if (!item) throw new HttpError(404, 'Record not found');
  if (req.user.role !== 'hospital_admin' && (item.verified || item.added_by !== req.user.id)) throw new HttpError(403, 'Verified clinical entries cannot be deleted; mark them resolved/stopped instead');
  await ITEM_MODELS[req.params.type].deleteOne({ id: item.id });
  await audit(req, 'RECORD_DELETED', { entity: req.params.type, entityId: item.id, patientId: pid, details: item });
  res.json({ ok: true });
});

// ---------- Encounters ----------
const vitalsSchema = z.object({ bp_sys: num, bp_dia: num, pulse: num, temp: num, spo2: num, glucose: num, weight: num, resp_rate: num }).partial();
const encounterSchema = z.object({
  type: z.enum(['OPD', 'IPD', 'Emergency', 'Follow-up', 'Teleconsult', 'Routine Checkup']),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  chief_complaint: z.string().trim().min(2).max(300),
  symptoms: str(1000), diagnosis: str(300), notes: str(4000),
  vitals: vitalsSchema.optional(),
  follow_up_date: date,
  prescriptions: z.array(ITEM_SCHEMAS.medications).max(20).default([]),
  labs: z.array(ITEM_SCHEMAS.labs).max(30).default([]),
  conditions: z.array(ITEM_SCHEMAS.conditions).max(10).default([]),
  doctor_id: z.coerce.number().int().optional(),
  override: z.boolean().default(false),
  override_reason: str(300),
});

r.post('/:id/encounters', requireRole('doctor', 'hospital_admin'), async (req, res) => {
  const pid = patientIdParam(req);
  const access = await assertClinicalAccess(req, pid);
  const data = encounterSchema.parse(req.body);
  const ctx = await buildContext(pid);
  const alerts = data.prescriptions.flatMap((m) => checkDrug(ctx, m.name));
  if (alerts.some((a) => a.level === 'critical') && !data.override)
    return res.status(409).json({ error: 'Prescription safety alerts require review', alerts });
  if (data.override && !data.override_reason) throw new HttpError(400, 'Provide a clinical reason to override safety alerts');

  const doc = req.user.doctor;
  const hospitalId = doc?.hospital_id ?? req.user.hospital_id ?? null;
  let doctorId = doc?.id ?? null;
  if (!doctorId && req.user.role === 'hospital_admin') {
    // Attribute a hospital-recorded visit to the treating doctor so pending assignments and appointments complete.
    let targetId = data.doctor_id ?? null;
    if (!targetId) {
      const asg = await Assignment.findOne({ patient_id: pid, hospital_id: hospitalId, status: 'active' }).sort({ id: -1 }).lean();
      targetId = asg?.doctor_id ?? null;
    }
    if (!targetId) {
      const apt = await Appointment.findOne({
        patient_id: pid, hospital_id: hospitalId, doctor_id: { $ne: null }, status: { $in: ['confirmed', 'requested'] },
      }).sort({ date: 1, time: 1, id: 1 }).lean();
      targetId = apt?.doctor_id ?? null;
    }
    if (targetId) {
      const targetDoc = await Doctor.findOne({ id: targetId, hospital_id: hospitalId }).lean();
      if (!targetDoc) throw new HttpError(400, 'Selected doctor does not belong to this hospital');
      if (data.doctor_id && !(await User.findOne({ id: targetDoc.user_id, role: 'doctor', status: 'active' }).select('id').lean()))
        throw new HttpError(400, 'Selected doctor is not active');
      doctorId = targetDoc.id;
    }
  }
  const [prev] = await Encounter.find({ patient_id: pid }).sort({ id: -1 }).limit(1).lean();
  const { prescriptions, labs, conditions, override, override_reason, doctor_id: _requestedDoctor, ...enc } = data;
  const hash = sha256(JSON.stringify({ prev: prev?.hash || null, pid, doctor: doctorId ?? req.user.id, ...data }));
  const detail = { ...enc, vitals: enc.vitals || null, patient_id: pid, doctor_id: doctorId, hospital_id: hospitalId, hash };
  const eid = await insert(Encounter, detail);

  // A recorded visit closes the doctor's open appointment and active assignment for this patient.
  let completedAppointment = null;
  let pendingCompleted = false;
  if (doctorId) {
    const nowIso = new Date().toISOString();
    const open = await Appointment.find({
      patient_id: pid, doctor_id: doctorId, hospital_id: hospitalId,
      status: { $in: ['confirmed', 'requested'] },
    }).sort({ date: 1, time: 1, id: 1 }).lean();
    if (open.length) {
      const apt = open.find((a) => a.status === 'confirmed') || open[0];
      await update(Appointment, apt.id, { status: 'completed', completed_at: nowIso, completed_by: req.user.id, encounter_id: eid });
      await audit(req, 'APPOINTMENT_UPDATED', {
        entity: 'appointment', entityId: apt.id, patientId: pid, hospitalId, emergency: access.mode === 'emergency',
        details: { status: 'completed', auto: true, via: 'encounter', encounter_id: eid, date: apt.date, time: apt.time },
      });
      completedAppointment = { id: apt.id, date: apt.date, time: apt.time };
      pendingCompleted = true;
    }
    const closed = await Assignment.updateMany(
      { patient_id: pid, doctor_id: doctorId, hospital_id: hospitalId, status: 'active' },
      { $set: { status: 'completed', completed_at: nowIso, completed_by: req.user.id, updated_at: nowIso } },
    );
    if (closed.modifiedCount) {
      await audit(req, 'PATIENT_VISIT_COMPLETED', {
        entity: 'assignment', entityId: pid, patientId: pid, hospitalId,
        details: { doctor_id: doctorId, encounter_id: eid, auto: true },
      });
      pendingCompleted = true;
    }
  }

  const meta = { patient_id: pid, added_by: req.user.id, hospital_id: hospitalId, verified: true, encounter_id: eid };
  for (const m of prescriptions) await insert(Medication, { ...m, ...meta, start_date: m.start_date || enc.date });
  for (const l of labs) await insert(Lab, { ...l, ...meta, flag: labFlag(l), date: l.date || enc.date });
  for (const c of conditions) await insert(Condition, { ...c, ...meta, onset_date: c.onset_date || enc.date });
  if (enc.vitals?.weight) await update(Patient, pid, { weight_kg: enc.vitals.weight });
  await audit(req, 'ENCOUNTER_CREATED', {
    entity: 'encounter', entityId: eid, patientId: pid, emergency: access.mode === 'emergency',
    details: { type: enc.type, diagnosis: enc.diagnosis, prescriptions: prescriptions.length, labs: labs.length, recordHash: hash, override: override ? override_reason : undefined, alerts: alerts.length ? alerts : undefined },
  });
  await notifyPatient(pid, 'Visit recorded', `${clinicianLabel(req.user)} recorded your ${enc.type} visit${enc.diagnosis ? ` — ${enc.diagnosis}` : ''}.`, '/patient/records');
  res.status(201).json({ id: eid, hash, alerts, appointment_completed: completedAppointment, pending_completed: pendingCompleted });
});

async function notifyPatient(pid, title, body, link = '/patient/records') {
  const p = await Patient.findOne({ id: Number(pid) }).select('user_id').lean();
  await notify(p?.user_id, { type: 'info', title, body, link });
}

// ---------- Documents (AES-256-GCM encrypted at rest) ----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new HttpError(400, 'Only PDF, JPG, PNG or WEBP files are allowed'), ok);
  },
});

r.post('/:id/documents', upload.single('file'), async (req, res) => {
  const pid = patientIdParam(req);
  if (!WRITE_ROLES.includes(req.user.role)) throw new HttpError(403, 'Only patients and clinicians can upload documents');
  const access = await assertClinicalAccess(req, pid);
  if (!req.file) throw new HttpError(400, 'File is required');
  const meta = z.object({
    title: z.string().trim().min(2).max(150),
    category: z.enum(['lab_report', 'prescription', 'imaging', 'discharge_summary', 'insurance', 'other']).default('other'),
    doc_date: date,
  }).parse(req.body);
  const { data, iv, tag } = encrypt(req.file.buffer);
  const storageName = `${Date.now()}-${randomToken(9)}.enc`;
  await writeEncryptedBlob(storageName, data);
  const isDoctor = isClinicianRole(req.user.role);
  const id = await insert(Document, {
    ...meta, patient_id: pid, uploaded_by: req.user.id, hospital_id: req.user.hospital_id ?? req.user.doctor?.hospital_id ?? null,
    filename: path.basename(req.file.originalname).slice(0, 200), mime: req.file.mimetype, size: req.file.size,
    storage_name: storageName, iv, tag, sha256: sha256(req.file.buffer),
    verified: isDoctor, verified_by: isDoctor ? req.user.id : null,
  });
  await audit(req, 'DOCUMENT_UPLOADED', { entity: 'document', entityId: id, patientId: pid, emergency: access.mode === 'emergency', details: { title: meta.title, category: meta.category, sha256: sha256(req.file.buffer) } });
  if (isDoctor) await notifyPatient(pid, 'New document added', `${clinicianLabel(req.user)} uploaded "${meta.title}".`);
  res.status(201).json({ id });
});

export const documentsRouter = Router();
documentsRouter.use(authenticate);

documentsRouter.get('/:docId', async (req, res) => {
  const d = await Document.findOne({ id: Number(req.params.docId) }).lean();
  if (!d) throw new HttpError(404, 'Document not found');
  let access;
  if (req.user.role === 'lab') {
    if (d.lab_id !== req.user.lab_id || d.uploaded_by !== req.user.id) throw new HttpError(403, 'Labs can only open reports they uploaded');
    access = { mode: 'lab_upload' };
  } else {
    access = await assertClinicalAccess(req, d.patient_id);
  }
  const buf = decrypt(await readEncryptedBlob(d.storage_name), d.iv, d.tag);
  if (sha256(buf) !== d.sha256) throw new HttpError(500, 'Document integrity check failed');
  await audit(req, 'DOCUMENT_VIEWED', { entity: 'document', entityId: d.id, patientId: d.patient_id, emergency: access.mode === 'emergency' });
  res.setHeader('Content-Type', d.mime);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(d.filename)}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buf);
});

documentsRouter.post('/:docId/verify', requireRole('doctor', 'hospital_admin'), async (req, res) => {
  const d = await Document.findOne({ id: Number(req.params.docId) }).lean();
  if (!d) throw new HttpError(404, 'Document not found');
  await assertClinicalAccess(req, d.patient_id);
  await update(Document, d.id, { verified: true, verified_by: req.user.id });
  await audit(req, 'DOCUMENT_VERIFIED', { entity: 'document', entityId: d.id, patientId: d.patient_id });
  await notifyPatient(d.patient_id, 'Document verified', `${clinicianLabel(req.user)} verified "${d.title}".`);
  res.json({ ok: true });
});

documentsRouter.patch('/:docId', requireRole('doctor', 'hospital_admin'), async (req, res) => {
  const d = await Document.findOne({ id: Number(req.params.docId) }).lean();
  if (!d) throw new HttpError(404, 'Document not found');
  await assertClinicalAccess(req, d.patient_id);
  const meta = z.object({
    title: z.string().trim().min(2).max(150).optional(),
    category: z.enum(['lab_report', 'prescription', 'imaging', 'discharge_summary', 'insurance', 'other']).optional(),
    doc_date: date,
  }).parse(req.body);
  await update(Document, d.id, meta);
  await audit(req, 'DOCUMENT_UPDATED', { entity: 'document', entityId: d.id, patientId: d.patient_id, details: meta });
  res.json({ ok: true });
});

documentsRouter.delete('/:docId', requireRole('doctor', 'hospital_admin'), async (req, res) => {
  const d = await Document.findOne({ id: Number(req.params.docId) }).lean();
  if (!d) throw new HttpError(404, 'Document not found');
  await assertClinicalAccess(req, d.patient_id);
  await Document.deleteOne({ id: d.id });
  if (d.storage_name) await Blob.deleteMany({ storage_name: d.storage_name });
  await audit(req, 'DOCUMENT_DELETED', { entity: 'document', entityId: d.id, patientId: d.patient_id, details: { title: d.title, category: d.category } });
  res.json({ ok: true });
});

export default r;
