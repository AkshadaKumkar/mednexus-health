import { Router } from 'express';
import { z } from 'zod';
import { Hospital, User, Patient, Laboratory, Encounter, Document, Consent, AuditLog, TestRequest, update } from '../db.js';
import { authenticate, requireRole, HttpError } from '../auth.js';
import { audit, verifyChain } from '../audit.js';
import { notify } from '../events.js';
import { llmEnabled } from '../ai.js';
import { loadUsers } from '../store.js';

const r = Router();
r.use(authenticate, requireRole('super_admin'));

const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const startOfMonthsAgo = (n) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return `${monthKey(d)}-01`;
};

r.get('/dashboard', async (_req, res) => {
  const now = new Date().toISOString();
  const start11 = startOfMonthsAgo(11);
  const [hospitals, pendingHospitals, labs, pendingLabs, doctors, patients, encounters, documents, activeConsents, emergencyAccesses, auditEntries, regHospitals, regPatients, crossHospitalRaw, hospitalStatusRaw, recentEmergencyRaw] = await Promise.all([
    Hospital.countDocuments({ status: 'approved' }),
    Hospital.countDocuments({ status: 'pending' }),
    Laboratory.countDocuments({ status: { $in: ['active', 'approved'] } }),
    Laboratory.countDocuments({ status: 'pending' }),
    User.countDocuments({ role: 'doctor', status: 'active' }),
    Patient.countDocuments(),
    Encounter.countDocuments(),
    Document.countDocuments(),
    Consent.countDocuments({ status: 'approved', $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }] }),
    Consent.countDocuments({ emergency: true }),
    AuditLog.countDocuments(),
    Hospital.aggregate([
      { $match: { created_at: { $gte: start11 } } },
      { $group: { _id: { $substrBytes: ['$created_at', 0, 7] }, n: { $sum: 1 } } },
    ]),
    Patient.aggregate([
      { $match: { created_at: { $gte: start11 } } },
      { $group: { _id: { $substrBytes: ['$created_at', 0, 7] }, n: { $sum: 1 } } },
    ]),
    Encounter.aggregate([
      { $group: { _id: '$hospital_id', pids: { $addToSet: '$patient_id' }, visits: { $sum: 1 } } },
      { $project: { patients: { $size: '$pids' }, visits: 1 } },
      { $sort: { visits: -1 } },
      { $limit: 8 },
    ]),
    Hospital.aggregate([
      { $match: { status: { $in: ['approved', 'suspended', 'rejected'] } } },
      { $group: { _id: '$status', value: { $sum: 1 } } },
    ]),
    AuditLog.find({ action: 'EMERGENCY_ACCESS' }).sort({ id: -1 }).limit(5).lean(),
  ]);

  const base = new Date();
  base.setUTCDate(1);
  const regMonths = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(base);
    d.setUTCMonth(base.getUTCMonth() - 11 + i);
    return monthKey(d);
  });
  const hRegMap = new Map(regHospitals.map((x) => [x._id, x.n]));
  const pRegMap = new Map(regPatients.map((x) => [x._id, x.n]));
  const statusCounts = new Map(hospitalStatusRaw.map((x) => [x._id, x.value]));
  const hospitalStatus = ['approved', 'suspended', 'rejected'].map((k) => ({ name: k[0].toUpperCase() + k.slice(1), value: statusCounts.get(k) ?? 0 }));


  const hospitalsList = await Hospital.find({ id: { $in: crossHospitalRaw.map((c) => c._id) } }).select('id name').lean();
  const hospitalMap = new Map(hospitalsList.map((h) => [h.id, h.name]));

  const emergencyPatients = await Patient.find({ id: { $in: [...new Set(recentEmergencyRaw.map((a) => a.patient_id).filter(Boolean))] } }).lean();
  const emergencyUsers = await loadUsers(emergencyPatients.map((p) => p.user_id));
  const emergencyHospitals = await Hospital.find({ id: { $in: [...new Set(recentEmergencyRaw.map((a) => a.hospital_id).filter(Boolean))] } }).select('id name').lean();
  const pMap = new Map(emergencyPatients.map((p) => [p.id, p]));
  const hMap = new Map(emergencyHospitals.map((h) => [h.id, h.name]));

  res.json({
    stats: {
      hospitals, pendingHospitals, labs, pendingLabs, doctors, patients, encounters, documents,
      activeConsents, emergencyAccesses, auditEntries,
    },
    ai: llmEnabled() ? 'LLM-enhanced' : 'Local clinical engine',
    registrations: regMonths.map((m) => ({ month: m, hospitals: hRegMap.get(m) ?? 0, patients: pRegMap.get(m) ?? 0 })),
    crossHospital: crossHospitalRaw.map((x) => ({ name: hospitalMap.get(x._id) ?? 'Unknown', patients: x.patients, visits: x.visits })),
    hospitalStatus,
    recentEmergency: recentEmergencyRaw.map((a) => {
      const p = pMap.get(a.patient_id);
      return { ts: a.ts, actor_name: a.actor_name, details: a.details, hospital: hMap.get(a.hospital_id) ?? null, patient: p ? emergencyUsers.get(p.user_id)?.name ?? null : null };
    }),
  });
});

r.get('/hospitals', async (_req, res) => {
  const hospitals = await Hospital.find().lean();
  const [admins, doctorCounts, encounterCounts] = await Promise.all([
    User.find({ role: 'hospital_admin' }).select('id name email hospital_id').lean(),
    User.aggregate([{ $match: { role: 'doctor', status: 'active' } }, { $group: { _id: '$hospital_id', n: { $sum: 1 } } }]),
    Encounter.aggregate([{ $group: { _id: '$hospital_id', n: { $sum: 1 } } }]),
  ]);
  const adminMap = new Map();
  for (const a of admins) if (!adminMap.has(a.hospital_id)) adminMap.set(a.hospital_id, a);
  const docMap = new Map(doctorCounts.map((x) => [x._id, x.n]));
  const encMap = new Map(encounterCounts.map((x) => [x._id, x.n]));
  const rows = hospitals.map((h) => ({
    ...h,
    admin_name: adminMap.get(h.id)?.name ?? null,
    admin_email: adminMap.get(h.id)?.email ?? null,
    doctors: docMap.get(h.id) ?? 0,
    encounters: encMap.get(h.id) ?? 0,
  }));
  rows.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(b.created_at).localeCompare(String(a.created_at)));
  res.json(rows);
});

r.patch('/hospitals/:id', async (req, res) => {
  const { status } = z.object({ status: z.enum(['approved', 'rejected', 'suspended']) }).parse(req.body);
  const h = await Hospital.findOne({ id: Number(req.params.id) }).lean();
  if (!h) throw new HttpError(404, 'Hospital not found');
  await update(Hospital, h.id, { status });
  const userStatus = status === 'approved' ? 'active' : 'suspended';
  await User.updateMany({ hospital_id: h.id, role: 'hospital_admin' }, { $set: { status: userStatus } });
  if (status !== 'approved') await User.updateMany({ hospital_id: h.id, role: 'doctor', status: 'active' }, { $set: { status: 'suspended' } });
  await audit(req, `HOSPITAL_${status.toUpperCase()}`, { entity: 'hospital', entityId: h.id, hospitalId: h.id, details: { name: h.name } });
  const admins = await User.find({ hospital_id: h.id, role: 'hospital_admin' }).select('id').lean();
  for (const u of admins)
    await notify(u.id, { type: status === 'approved' ? 'success' : 'warning', title: `Hospital ${status}`, body: `${h.name} has been ${status} on the MedNexus network.` });
  res.json({ ok: true });
});

r.get('/labs', async (_req, res) => {
  const labs = await Laboratory.find().lean();
  const [admins, testCounts, pendingCounts] = await Promise.all([
    User.find({ role: 'lab' }).select('id name email lab_id status').lean(),
    TestRequest.aggregate([{ $group: { _id: '$lab_id', n: { $sum: 1 } } }]),
    TestRequest.aggregate([{ $match: { status: 'pending' } }, { $group: { _id: '$lab_id', n: { $sum: 1 } } }]),
  ]);
  const adminMap = new Map();
  for (const a of admins) if (!adminMap.has(a.lab_id)) adminMap.set(a.lab_id, a);
  const reqMap = new Map(testCounts.map((x) => [x._id, x.n]));
  const pendMap = new Map(pendingCounts.map((x) => [x._id, x.n]));
  const rows = labs.map((l) => ({
    ...l,
    admin_name: adminMap.get(l.id)?.name ?? null,
    admin_email: adminMap.get(l.id)?.email ?? null,
    admin_status: adminMap.get(l.id)?.status ?? null,
    requests: reqMap.get(l.id) ?? 0,
    pending_requests: pendMap.get(l.id) ?? 0,
  }));
  rows.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(b.created_at).localeCompare(String(a.created_at)));
  res.json(rows);
});

r.patch('/labs/:id', async (req, res) => {
  const { status } = z.object({ status: z.enum(['approved', 'rejected', 'suspended']) }).parse(req.body);
  const lab = await Laboratory.findOne({ id: Number(req.params.id) }).lean();
  if (!lab) throw new HttpError(404, 'Lab not found');
  await update(Laboratory, lab.id, { status });
  const userStatus = status === 'approved' ? 'active' : 'suspended';
  await User.updateMany({ lab_id: lab.id, role: 'lab' }, { $set: { status: userStatus } });
  await audit(req, `LAB_${status.toUpperCase()}`, { entity: 'lab', entityId: lab.id, details: { name: lab.name } });
  const admins = await User.find({ lab_id: lab.id, role: 'lab' }).select('id').lean();
  for (const u of admins)
    await notify(u.id, { type: status === 'approved' ? 'success' : 'warning', title: `Lab ${status}`, body: `${lab.name} has been ${status} on the MedNexus network.` });
  res.json({ ok: true });
});

r.get('/users', async (req, res) => {
  const role = z.enum(['patient', 'doctor', 'hospital_admin', 'lab', 'super_admin']).optional().parse(req.query.role || undefined);
  const users = await User.find(role ? { role } : {}).sort({ created_at: -1 }).limit(1000).lean();
  const hospitals = await Hospital.find({ id: { $in: [...new Set(users.map((u) => u.hospital_id).filter(Boolean))] } }).select('id name').lean();
  const labs = await Laboratory.find({ id: { $in: [...new Set(users.map((u) => u.lab_id).filter(Boolean))] } }).select('id name code').lean();
  const patients = await Patient.find({ user_id: { $in: users.filter((u) => u.role === 'patient').map((u) => u.id) } }).select('user_id health_id').lean();
  const hMap = new Map(hospitals.map((h) => [h.id, h.name]));
  const lMap = new Map(labs.map((l) => [l.id, l]));
  const pMap = new Map(patients.map((p) => [p.user_id, p.health_id]));
  res.json(users.map((u) => ({
    id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone, status: u.status,
    created_at: u.created_at, last_login: u.last_login,
    hospital_name: hMap.get(u.hospital_id) ?? null,
    lab_name: lMap.get(u.lab_id)?.name ?? null,
    lab_code: lMap.get(u.lab_id)?.code ?? null,
    health_id: pMap.get(u.id) ?? null,
  })));
});

r.patch('/users/:id', async (req, res) => {
  const { status } = z.object({ status: z.enum(['active', 'suspended']) }).parse(req.body);
  const u = await User.findOne({ id: Number(req.params.id) }).select('id role name').lean();
  if (!u) throw new HttpError(404, 'User not found');
  if (u.id === req.user.id) throw new HttpError(400, 'You cannot change your own status');
  await update(User, u.id, { status });
  await audit(req, `USER_${status.toUpperCase()}`, { entity: 'user', entityId: u.id, details: { name: u.name, role: u.role } });
  res.json({ ok: true });
});

r.get('/audit', async (req, res) => {
  const q = z.object({ action: z.string().optional(), limit: z.coerce.number().int().min(1).max(2000).default(500) }).parse(req.query);
  const filter = {};
  if (q.action) filter.action = q.action;
  const rows = await AuditLog.find(filter).sort({ id: -1 }).limit(q.limit).lean();
  const [hospitals, patients] = await Promise.all([
    Hospital.find({ id: { $in: [...new Set(rows.map((a) => a.hospital_id).filter(Boolean))] } }).select('id name').lean(),
    Patient.find({ id: { $in: [...new Set(rows.map((a) => a.patient_id).filter(Boolean))] } }).lean(),
  ]);
  const users = await loadUsers(patients.map((p) => p.user_id));
  const hMap = new Map(hospitals.map((h) => [h.id, h.name]));
  const pMap = new Map(patients.map((p) => [p.id, p]));
  res.json(rows.map((a) => {
    const p = pMap.get(a.patient_id);
    return { ...a, hospital_name: hMap.get(a.hospital_id) ?? null, patient_name: p ? users.get(p.user_id)?.name ?? null : null };
  }));
});

r.get('/audit/verify', async (req, res) => {
  const result = await verifyChain();
  await audit(req, 'AUDIT_CHAIN_VERIFIED', { details: { valid: result.valid, total: result.total } });
  res.json(result);
});

export default r;
