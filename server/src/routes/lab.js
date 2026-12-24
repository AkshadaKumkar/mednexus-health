import { Router } from 'express';
import path from 'node:path';
import multer from 'multer';
import { z } from 'zod';
import { Patient, Doctor, Lab, Document, Blob, TestRequest, Laboratory, LAB_SERVICES, insert, update } from '../db.js';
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
function labRequestFilter(lab, services) {
  return {
    $or: [
      { lab_id: lab.id },
      { lab_id: null, status: 'pending', test_type: { $in: services } },
    ],
  };
}

async function serializeTestRequests(lab, services, rows) {
  const patients = await loadPatients([...new Set(rows.map((r) => r.patient_id).filter(Boolean))]);
  const doctors = await loadDoctors([...new Set(rows.map((r) => r.doctor_id).filter(Boolean))]);
  const hospitals = await loadHospitals([...new Set(rows.map((r) => r.hospital_id).filter(Boolean))]);
  return rows.map((t) => {
    const p = patients.get(t.patient_id);
    const d = doctors.get(t.doctor_id);
    return {
      id: t.id, patient_id: t.patient_id, patient_name: p?.name ?? null, health_id: p?.health_id ?? null,
      doctor_name: d?.name ?? null, specialization: d?.specialization ?? null,
      hospital_name: hospitals.get(t.hospital_id)?.name ?? null,
      lab_id: t.lab_id ?? null, mine: t.lab_id === lab.id, report_document_id: t.report_document_id ?? null,
      test_type: t.test_type, prescription_text: t.prescription_text,
      status: t.status, rejection_reason: t.rejection_reason ?? null,
      created_at: t.created_at, updated_at: t.updated_at ?? null,
      can_start: t.status === 'pending' && services.includes(t.test_type) && (!t.lab_id || t.lab_id === lab.id),
    };
  });
}

r.get('/requests', async (req, res) => {
  const q = z.object({ q: z.string().trim().optional() }).parse(req.query);
  const lab = req.user.lab;
  if (!lab) throw new HttpError(403, 'Lab profile not linked to this account');
  const services = labServices(req);
  let filter;
  let patient = null;
  if (q.q) {
    const pid = await resolvePatientId(q.q);
    filter = { patient_id: pid };
    const map = await loadPatients([pid]);
    patient = map.get(pid) || null;
  } else {
    filter = labRequestFilter(lab, services);
  }
  const rows = await TestRequest.find(filter).sort({ id: -1 }).limit(200).lean();
  res.json({
    patient: patient ? { id: patient.id, name: patient.name, health_id: patient.health_id, age: ageOf(patient.dob), gender: patient.gender, blood_group: patient.blood_group } : null,
    services,
    requests: await serializeTestRequests(lab, services, rows),
  });
});

// Every request addressed to this lab, grouped for the Requested Tests page.
r.get('/requested-tests', async (req, res) => {
  const lab = req.user.lab;
  if (!lab) throw new HttpError(403, 'Lab profile not linked to this account');
  const services = labServices(req);
  const rows = await TestRequest.find(labRequestFilter(lab, services)).sort({ id: -1 }).limit(500).lean();
  const requests = await serializeTestRequests(lab, services, rows);
  const counts = {
    total: requests.length,
    request: requests.filter((t) => t.status === 'pending').length,
    completed: requests.filter((t) => t.status === 'completed').length,
    pending: requests.filter((t) => t.status === 'in_progress').length,
    rejected: requests.filter((t) => t.status === 'rejected').length,
  };
  res.json({ lab: { id: lab.id, name: lab.name }, services, counts, requests });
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

r.post('/requests/:id/reject', async (req, res) => {
  const lab = req.user.lab;
  if (!lab) throw new HttpError(403, 'Lab profile not linked to this account');
  const services = labServices(req);
  const body = z.object({
    reason: z.string().trim().max(300).optional().nullable().or(z.literal('').transform(() => null)),
  }).parse(req.body || {});
  const t = await TestRequest.findOne({ id: Number(req.params.id) }).lean();
  if (!t) throw new HttpError(404, 'Test request not found');
  if (t.lab_id && t.lab_id !== lab.id) throw new HttpError(403, 'This test is assigned to another laboratory');
  if (!t.lab_id && !services.includes(t.test_type)) throw new HttpError(403, `Your lab has not enabled the ${t.test_type} service`);
  if (t.status !== 'pending') throw new HttpError(409, `Only pending requests can be rejected (this one is ${String(t.status).replace(/_/g, ' ')})`);
  await update(TestRequest, t.id, { status: 'rejected', lab_id: lab.id, rejection_reason: body.reason, updated_at: new Date().toISOString() });
  await audit(req, 'TEST_REJECTED', {
    entity: 'test_request', entityId: t.id, patientId: t.patient_id,
    details: { test_type: t.test_type, reason: body.reason, lab: lab.name },
  });
  const p = await Patient.findOne({ id: t.patient_id }).select('user_id').lean();
  await notify(p?.user_id, {
    type: 'warning', title: 'Lab test request rejected',
    body: `${lab.name} could not accept your ${t.test_type} request${body.reason ? `: ${body.reason}` : ''}. Please contact your doctor to choose another laboratory.`,
    link: '/patient/records',
  });
  const doc = t.doctor_id ? await Doctor.findOne({ id: t.doctor_id }).select('user_id').lean() : null;
  if (doc) {
    await notify(doc.user_id, {
      type: 'warning', title: 'Test request rejected',
      body: `${lab.name} rejected the ${t.test_type} request${body.reason ? `: ${body.reason}` : ''}. Please choose another laboratory.`,
      link: `/doctor/patients/${t.patient_id}`,
    });
  }
  res.json({ ok: true, status: 'rejected' });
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

const myLabId = (req) => req.user.lab_id ?? req.user.lab?.id;

async function findOwnReport(req, id) {
  const labId = myLabId(req);
  if (!labId) throw new HttpError(403, 'Lab profile not linked to this account');
  const doc = await Document.findOne({ id: Number(id), lab_id: labId }).lean();
  if (!doc) throw new HttpError(404, 'Report not found or does not belong to your lab');
  return doc;
}

const serializeTest = (t) => ({
  test_name: t.test_name, value: t.value, unit: t.unit, ref_low: t.ref_low, ref_high: t.ref_high, flag: t.flag,
});

function legacyTestFilter(doc) {
  return { patient_id: doc.patient_id, added_by: doc.uploaded_by, date: doc.doc_date, document_id: { $exists: false } };
}

async function testsForDoc(doc) {
  const linked = await Lab.find({ document_id: doc.id }).sort({ id: 1 }).lean();
  if (linked.length) return linked;
  // Legacy reports uploaded before document_id was stored on Lab rows.
  return Lab.find(legacyTestFilter(doc)).sort({ id: 1 }).lean();
}

function parseTests(raw) {
  try {
    return z.array(testRow).max(40).parse(JSON.parse(raw || '[]'));
  } catch (e) {
    if (e instanceof SyntaxError) throw new HttpError(400, 'Test results must be valid JSON');
    throw e;
  }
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
  const rows = parseTests(meta.tests);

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
      document_id: docId,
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
  const list = await Document.find({ lab_id: myLabId(req) }).sort({ created_at: -1 }).limit(200).lean();
  const map = await loadPatients([...new Set(list.map((d) => d.patient_id))]);
  const ids = list.map((d) => d.id);
  const linked = await Lab.find({ document_id: { $in: ids } }).sort({ id: 1 }).lean();
  const testsByDoc = new Map();
  for (const t of linked) {
    if (!testsByDoc.has(t.document_id)) testsByDoc.set(t.document_id, []);
    testsByDoc.get(t.document_id).push(t);
  }
  for (const d of list) {
    if (testsByDoc.has(d.id)) continue;
    const legacy = await Lab.find(legacyTestFilter(d)).sort({ id: 1 }).lean();
    if (legacy.length) testsByDoc.set(d.id, legacy);
  }
  const requests = await TestRequest.find({ report_document_id: { $in: ids } }).select('id report_document_id test_type status').lean();
  const reqMap = new Map(requests.map((t) => [t.report_document_id, t]));
  res.json(list.map((d) => ({
    id: d.id, title: d.title, doc_date: d.doc_date, created_at: d.created_at, size: d.size, mime: d.mime,
    sha256: d.sha256, patient_id: d.patient_id,
    patient_name: map.get(d.patient_id)?.name ?? null,
    health_id: map.get(d.patient_id)?.health_id ?? null,
    tests: (testsByDoc.get(d.id) || []).map(serializeTest),
    test_type: reqMap.get(d.id)?.test_type ?? null,
    request_id: reqMap.get(d.id)?.id ?? null,
  })));
});

// ---------- Edit / replace a report uploaded by this lab ----------
r.patch('/reports/:id', upload.single('file'), async (req, res) => {
  const doc = await findOwnReport(req, req.params.id);
  const meta = z.object({
    title: z.string().trim().min(2).max(150).optional(),
    doc_date: date,
    tests: z.string().optional(),
  }).parse(req.body);
  const wantsTests = meta.tests !== undefined;
  const rows = wantsTests ? parseTests(meta.tests) : null;
  if (meta.title === undefined && meta.doc_date === undefined && !wantsTests && !req.file) {
    throw new HttpError(400, 'Nothing to update');
  }

  const patch = {};
  if (meta.title !== undefined) patch.title = meta.title;
  if (meta.doc_date !== undefined) patch.doc_date = meta.doc_date;
  if (req.file) {
    const { data, iv, tag } = encrypt(req.file.buffer);
    const storageName = `${Date.now()}-${randomToken(9)}.enc`;
    await writeEncryptedBlob(storageName, data);
    patch.storage_name = storageName;
    patch.iv = iv;
    patch.tag = tag;
    patch.sha256 = sha256(req.file.buffer);
    patch.filename = path.basename(req.file.originalname).slice(0, 200);
    patch.mime = req.file.mimetype;
    patch.size = req.file.size;
    patch.verified = true;
    patch.verified_by = req.user.id;
  }
  if (Object.keys(patch).length) await update(Document, doc.id, patch);
  if (req.file && doc.storage_name && doc.storage_name !== patch.storage_name) {
    await Blob.deleteOne({ storage_name: doc.storage_name }).catch(() => {});
  }

  const newDate = meta.doc_date !== undefined ? meta.doc_date : doc.doc_date;
  const resultDate = newDate || new Date().toISOString().slice(0, 10);
  if (wantsTests) {
    await Lab.deleteMany({ $or: [{ document_id: doc.id }, legacyTestFilter(doc)] });
    for (const row of rows) {
      await insert(Lab, {
        patient_id: doc.patient_id, added_by: req.user.id, hospital_id: null, verified: true,
        document_id: doc.id,
        test_name: row.test_name, value: row.value, unit: row.unit ?? null,
        ref_low: row.ref_low ?? null, ref_high: row.ref_high ?? null,
        flag: flagFor(row), date: resultDate,
      });
    }
  } else if (meta.doc_date !== undefined) {
    await Lab.updateMany({ $or: [{ document_id: doc.id }, legacyTestFilter(doc)] }, { $set: { date: meta.doc_date } });
  }

  const request = await TestRequest.findOne({ report_document_id: doc.id }).select('id').lean();
  if (request) await update(TestRequest, request.id, { updated_at: new Date().toISOString() });

  const title = patch.title ?? doc.title;
  await audit(req, 'LAB_REPORT_UPDATED', {
    entity: 'document', entityId: doc.id, patientId: doc.patient_id,
    details: { title, previous_title: doc.title, replaced_file: !!req.file, tests: wantsTests ? rows.length : undefined, lab: req.user.name },
  });
  const p = await Patient.findOne({ id: doc.patient_id }).select('user_id').lean();
  await notify(p?.user_id, {
    type: 'info', title: 'Lab report updated',
    body: `${req.user.name} updated "${title}"${req.file ? ' (replacement file attached)' : ''} on your profile.`,
    link: '/patient/records',
  });
  res.json({ ok: true, id: doc.id, title, doc_date: newDate ?? null, tests: wantsTests ? rows.length : undefined, replaced_file: !!req.file });
});

// ---------- Delete a report uploaded by this lab ----------
r.delete('/reports/:id', async (req, res) => {
  const doc = await findOwnReport(req, req.params.id);
  await Lab.deleteMany({ $or: [{ document_id: doc.id }, legacyTestFilter(doc)] });
  await Document.deleteOne({ id: doc.id });
  if (doc.storage_name) await Blob.deleteOne({ storage_name: doc.storage_name }).catch(() => {});

  const request = await TestRequest.findOne({ report_document_id: doc.id }).lean();
  if (request && request.status === 'completed') {
    await update(TestRequest, request.id, {
      status: 'in_progress', lab_id: myLabId(req), report_document_id: null, updated_at: new Date().toISOString(),
    });
    await audit(req, 'TEST_REOPENED', {
      entity: 'test_request', entityId: request.id, patientId: doc.patient_id,
      details: { test_type: request.test_type, reason: 'lab_report_deleted', report_document_id: doc.id },
    });
  } else if (request) {
    await update(TestRequest, request.id, { report_document_id: null, updated_at: new Date().toISOString() });
  }

  await audit(req, 'LAB_REPORT_DELETED', {
    entity: 'document', entityId: doc.id, patientId: doc.patient_id,
    details: { title: doc.title, sha256: doc.sha256, lab: req.user.name, reopened_test_id: request?.id ?? null },
  });
  const p = await Patient.findOne({ id: doc.patient_id }).select('user_id').lean();
  await notify(p?.user_id, {
    type: 'warning', title: 'Lab report removed',
    body: `${req.user.name} removed "${doc.title}" from your profile${request ? '. The linked test is open again so a corrected report can be uploaded.' : '.'}`,
    link: '/patient/records',
  });
  res.json({ ok: true, id: doc.id, deleted: true });
});

export default r;