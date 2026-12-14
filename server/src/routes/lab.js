import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { Patient, Lab, Document, TestRequest, Laboratory, LAB_SERVICES, insert, update } from '../db.js';
import { writeEncryptedBlob } from '../files.js';
import { authenticate, requireRole, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { encrypt, sha256, randomToken } from '../crypto.js';
import { loadPatients, loadDoctors, loadHospitals } from '../store.js';
import { ageOf } from '../ai.js';
import { resolvePatientId } from '../lookup.js';

const r = Router();
r.use(authenticate, requireRole('lab'));

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional().nullable().or(z.literal('').transform(() => null));

const labServices = (req) => req.user.lab?.services?.length ? req.user.lab.services : LAB_SERVICES;

r.get('/me', async (req, res) => {
  const lab = req.user.lab;
  if (!lab) throw new HttpError(403, 'Lab profile not linked to this account');
  const month = new Date().toISOString().slice(0, 7);
  const services = labServices(req);
  const [reports, patients, thisMonth, recent, openRequests] = await Promise.all([
    Document.countDocuments({ lab_id: lab.id }),
    Document.distinct('patient_id', { lab_id: lab.id }),
    Document.countDocuments({ lab_id: lab.id, created_at: { $gte: month } }),
    Document.find({ lab_id: lab.id }).sort({ created_at: -1 }).limit(5).lean(),
    TestRequest.countDocuments({
      $or: [
        { lab_id: lab.id, status: { $in: ['pending', 'in_progress'] } },
        { lab_id: null, status: 'pending', test_type: { $in: services } },
      ],
    }),
  ]);
  const map = await loadPatients([...new Set(recent.map((d) => d.patient_id))]);
  res.json({
    lab: { ...lab, services },
    contact: { name: req.user.name, email: req.user.email, phone: req.user.phone ?? null },
    stats: { reports, patients: patients.length, this_month: thisMonth, open_requests: openRequests },
    recent: recent.map((d) => ({
      id: d.id, title: d.title, category: d.category, doc_date: d.doc_date, created_at: d.created_at,
      patient_id: d.patient_id, patient_name: map.get(d.patient_id)?.name ?? null,
      health_id: map.get(d.patient_id)?.health_id ?? null,
    })),
  });
});

r.patch('/services', async (req, res) => {
  const { services } = z.object({ services: z.array(z.enum(LAB_SERVICES)).min(1).max(LAB_SERVICES.length) }).parse(req.body);
  await update(Laboratory, req.user.lab.id, { services });
  await audit(req, 'LAB_SERVICES_UPDATED', { entity: 'lab', entityId: req.user.lab.id, details: { services } });
  res.json({ ok: true, services });
});

// ---------- Patient card lookup (identity only, no clinical history) ----------
r.get('/lookup', async (req, res) => {
  const pid = await resolvePatientId(req.query.q);
  const p = await loadPatients([pid]);
  const full = p.get(pid);
  await audit(req, 'PATIENT_LOOKUP', { entity: 'patient', entityId: pid, patientId: pid });
  const mine = await Document.findOne({ lab_id: req.user.lab_id, patient_id: pid }).sort({ created_at: -1 }).select('id title created_at').lean();
  res.json({
    id: full.id, name: full.name, health_id: full.health_id, age: ageOf(full.dob),
    gender: full.gender, blood_group: full.blood_group, city: full.city, photo: full.photo ?? null,
    lab_reports: await Document.countDocuments({ lab_id: req.user.lab_id, patient_id: pid }),
    last_report: mine || null,
  });
});

// ---------- Doctor test requests (read-only prescription for the lab) ----------
r.get('/requests', async (req, res) => {
  const q = z.object({ q: z.string().trim().optional() }).parse(req.query);
  const lab = req.user.lab;
  const services = labServices(req);
  let filter;
  let patient = null;
  if (q.q) {
    const pid = await resolvePatientId(q.q);
    filter = { patient_id: pid };
    const map = await loadPatients([pid]);
    patient = map.get(pid) || null;
  } else {
    filter = {
      $or: [
        { lab_id: lab.id },
        { lab_id: null, status: 'pending', test_type: { $in: services } },
      ],
    };
  }
  const rows = await TestRequest.find(filter).sort({ id: -1 }).limit(200).lean();
  const patients = await loadPatients([...new Set(rows.map((r) => r.patient_id))]);
  const doctors = await loadDoctors([...new Set(rows.map((r) => r.doctor_id))]);
  const hospitals = await loadHospitals([...new Set(rows.map((r) => r.hospital_id).filter(Boolean))]);
  res.json({
    patient: patient ? { id: patient.id, name: patient.name, health_id: patient.health_id, age: ageOf(patient.dob), gender: patient.gender, blood_group: patient.blood_group } : null,
    services,
    requests: rows.map((t) => {
      const p = patients.get(t.patient_id);
      const d = doctors.get(t.doctor_id);
      return {
        id: t.id, patient_id: t.patient_id, patient_name: p?.name ?? null, health_id: p?.health_id ?? null,
        doctor_name: d?.name ?? null, specialization: d?.specialization ?? null,
        hospital_name: hospitals.get(t.hospital_id)?.name ?? null,
        lab_id: t.lab_id ?? null, mine: t.lab_id === lab.id, report_document_id: t.report_document_id ?? null,
        test_type: t.test_type, prescription_text: t.prescription_text,
        status: t.status, created_at: t.created_at, updated_at: t.updated_at ?? null,
        can_start: t.status === 'pending' && services.includes(t.test_type) && (!t.lab_id || t.lab_id === lab.id),
      };
    }),
  });
});

r.post('/requests/:id/start', async (req, res) => {
  const lab = req.user.lab;
  const services = labServices(req);
  const t = await TestRequest.findOne({ id: Number(req.params.id) }).lean();
  if (!t) throw new HttpError(404, 'Test request not found');
  if (t.lab_id && t.lab_id !== lab.id) throw new HttpError(403, 'This test is assigned to another laboratory');
  if (!services.includes(t.test_type)) throw new HttpError(403, `Your lab has not enabled the ${t.test_type} service`);
  if (t.status !== 'pending') throw new HttpError(409, `Test is already ${t.status}`);
  await update(TestRequest, t.id, { status: 'in_progress', lab_id: lab.id, updated_at: new Date().toISOString() });
  await audit(req, 'TEST_STARTED', { entity: 'test_request', entityId: t.id, patientId: t.patient_id, details: { test_type: t.test_type, lab: lab.name } });
  const p = await Patient.findOne({ id: t.patient_id }).select('user_id').lean();
  await notify(p?.user_id, { type: 'info', title: 'Lab test in progress', body: `${lab.name} has started your ${t.test_type}. The report will appear in your records once ready.`, link: '/patient/records' });
  res.json({ ok: true, status: 'in_progress' });
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new HttpError(400, 'Only PDF, JPG, PNG or WEBP files are allowed'), ok);
  },
});

const testRow = z.object({
  test_name: z.string().trim().min(1).max(120),
  value: z.coerce.number().finite(),
  unit: z.string().trim().max(30).optional().nullable().or(z.literal('').transform(() => null)),
  ref_low: z.coerce.number().optional().nullable().or(z.literal('').transform(() => null)),
  ref_high: z.coerce.number().optional().nullable().or(z.literal('').transform(() => null)),
  flag: z.enum(['low', 'normal', 'high', 'critical']).optional().nullable().or(z.literal('').transform(() => null)),
});

function flagFor(row) {
  if (row.flag) return row.flag;
  if (row.ref_low != null && row.value < row.ref_low) return 'low';
  if (row.ref_high != null && row.value > row.ref_high) return 'high';
  return 'normal';
}

// ---------- Upload a lab report straight into the patient's profile ----------
r.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Report file is required');
  const meta = z.object({
    q: z.string().trim().min(1),
    title: z.string().trim().min(2).max(150),
    doc_date: date,
    tests: z.string().optional().default('[]'),
    test_type: z.string().trim().max(40).optional().nullable().or(z.literal('').transform(() => null)),
    test_request_id: z.coerce.number().int().positive().optional().nullable().or(z.literal('').transform(() => null)),
  }).parse(req.body);
  let rows = [];
  try { rows = z.array(testRow).max(40).parse(JSON.parse(meta.tests || '[]')); }
  catch (e) {
    if (e instanceof SyntaxError) throw new HttpError(400, 'Test results must be valid JSON');
    throw e;
  }

  const pid = await resolvePatientId(meta.q);
  const lab = req.user.lab;
  const services = labServices(req);
  let request = null;
  let testType = meta.test_type;
  if (meta.test_request_id) {
    request = await TestRequest.findOne({ id: meta.test_request_id }).lean();
    if (!request) throw new HttpError(404, 'Test request not found');
    if (request.patient_id !== pid) throw new HttpError(400, 'Test request belongs to a different patient');
    if (request.lab_id && request.lab_id !== lab.id) throw new HttpError(403, 'This test was assigned to another laboratory');
    if (!['pending', 'in_progress'].includes(request.status)) throw new HttpError(409, `Test request is already ${request.status}`);
    testType = request.test_type;
  }
  if (!testType) throw new HttpError(400, 'Choose the test type performed');
  if (!services.includes(testType)) throw new HttpError(403, `Your lab has not enabled the ${testType} service`);

  const day = meta.doc_date || new Date().toISOString().slice(0, 10);
  const { data, iv, tag } = encrypt(req.file.buffer);
  const storageName = `${Date.now()}-${randomToken(9)}.enc`;
  await writeEncryptedBlob(storageName, data);
  const digest = sha256(req.file.buffer);
  const docId = await insert(Document, {
    patient_id: pid, uploaded_by: req.user.id, lab_id: req.user.lab_id, hospital_id: null,
    category: 'lab_report', title: meta.title, doc_date: day,
    filename: path.basename(req.file.originalname).slice(0, 200), mime: req.file.mimetype, size: req.file.size,
    storage_name: storageName, iv, tag, sha256: digest,
    verified: true, verified_by: req.user.id,
  });
  for (const row of rows) {
    await insert(Lab, {
      patient_id: pid, added_by: req.user.id, hospital_id: null, verified: true,
      test_name: row.test_name, value: row.value, unit: row.unit ?? null,
      ref_low: row.ref_low ?? null, ref_high: row.ref_high ?? null,
      flag: flagFor(row), date: day,
    });
  }
  if (request) {
    await update(TestRequest, request.id, {
      status: 'completed', lab_id: lab.id, report_document_id: docId, test_type: testType, updated_at: new Date().toISOString(),
    });
    await audit(req, 'TEST_COMPLETED', { entity: 'test_request', entityId: request.id, patientId: pid, details: { test_type: testType, report_document_id: docId } });
  }
  await audit(req, 'LAB_REPORT_UPLOADED', {
    entity: 'document', entityId: docId, patientId: pid,
    details: { title: meta.title, sha256: digest, tests: rows.length, test_type: testType, lab: lab?.name ?? req.user.name },
  });
  const p = await Patient.findOne({ id: pid }).select('user_id health_id').lean();
  await notify(p?.user_id, {
    type: 'info',
    title: request ? 'Lab report ready' : 'Lab report uploaded',
    body: `${req.user.name} uploaded "${meta.title}"${rows.length ? ` with ${rows.length} test result${rows.length > 1 ? 's' : ''}` : ''} to your profile.`,
    link: '/patient/records',
  });
  res.status(201).json({ id: docId, patient_id: pid, health_id: p?.health_id ?? null, tests: rows.length, test_type: testType, request_id: request?.id ?? null });
});

// ---------- Reports uploaded by this lab ----------
r.get('/reports', async (req, res) => {
  const list = await Document.find({ lab_id: req.user.lab_id }).sort({ created_at: -1 }).limit(200).lean();
  const map = await loadPatients([...new Set(list.map((d) => d.patient_id))]);
  res.json(list.map((d) => ({
    id: d.id, title: d.title, doc_date: d.doc_date, created_at: d.created_at, size: d.size, mime: d.mime,
    sha256: d.sha256, patient_id: d.patient_id,
    patient_name: map.get(d.patient_id)?.name ?? null,
    health_id: map.get(d.patient_id)?.health_id ?? null,
  })));
});

export default r;