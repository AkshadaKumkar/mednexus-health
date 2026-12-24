import { Router } from 'express';
import { z } from 'zod';
import { Consent, Patient, Doctor, Hospital, Encounter, Appointment, Allergy, Condition, Assignment, TestRequest, Laboratory, LAB_SERVICES, User, insert } from '../db.js';
import { authenticate, requireRole, assertClinicalAccess, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { loadUsers, lastVisitMap } from '../store.js';
import { ageOf } from '../ai.js';

const r = Router();
r.use(authenticate, requireRole('doctor'));

const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

r.get('/patients', async (req, res) => {
  const d = req.user.doctor;
  const now = new Date().toISOString();
  const [consents, assignments, hospital] = await Promise.all([
    Consent.find({
      doctor_id: d.id, status: 'approved',
      $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }],
    }).sort({ id: -1 }).lean(),
    Assignment.find({ doctor_id: d.id, status: 'active' }).sort({ id: -1 }).lean(),
    Hospital.findOne({ id: d.hospital_id }).select('privacy').lean(),
  ]);
  const byPatient = new Map();
  for (const c of consents) if (!byPatient.has(c.patient_id)) byPatient.set(c.patient_id, c);
  for (const a of assignments) if (!byPatient.has(a.patient_id)) byPatient.set(a.patient_id, { assigned: a });
  const pids = [...byPatient.keys()];
  const [patients, pendingConsents] = await Promise.all([
    Patient.find({ id: { $in: pids } }).lean(),
    Consent.find({ doctor_id: d.id, status: 'pending', patient_id: { $in: pids } }).select('patient_id').lean(),
  ]);
  const pendingSet = new Set(pendingConsents.map((c) => c.patient_id));
  const users = await loadUsers([...new Set(patients.map((p) => p.user_id))]);
  const [lastVisits, severe, chronic] = await Promise.all([
    lastVisitMap(pids),
    Allergy.aggregate([{ $match: { patient_id: { $in: pids }, severity: 'severe' } }, { $group: { _id: '$patient_id', n: { $sum: 1 } } }]),
    Condition.find({ patient_id: { $in: pids }, status: 'active', chronic: true }).lean(),
  ]);
  const severeMap = new Map(severe.map((x) => [x._id, x.n]));
  const chronicMap = new Map();
  for (const c of chronic) {
    if (!chronicMap.has(c.patient_id)) chronicMap.set(c.patient_id, []);
    chronicMap.get(c.patient_id).push(c.name);
  }
  const showPhone = hospital?.privacy?.doctor_view_phone !== false;
  const rows = patients.map((p) => {
    const c = byPatient.get(p.id);
    const isConsent = !!c?.status;
    return {
      id: p.id, health_id: p.health_id, dob: p.dob, gender: p.gender, blood_group: p.blood_group, city: p.city,
      name: users.get(p.user_id)?.name ?? null, phone: showPhone ? users.get(p.user_id)?.phone ?? null : null,
      source: isConsent ? 'consent' : 'assigned',
      has_consent: isConsent,
      pending_request: !isConsent && pendingSet.has(p.id),
      consent_id: isConsent ? c.id : null, expires_at: c?.expires_at ?? null, emergency: c?.emergency ?? false, purpose: c?.purpose ?? null,
      assigned_at: !isConsent ? c?.assigned?.created_at ?? null : null,
      incomplete: !!p.incomplete,
      last_visit: lastVisits.get(p.id) ?? null,
      severe_allergies: isConsent ? severeMap.get(p.id) ?? 0 : 0,
      chronic: isConsent ? (chronicMap.get(p.id) || []).join(', ') || null : null,
    };
  });
  rows.sort((a, b) => String(b.last_visit || b.assigned_at || '').localeCompare(String(a.last_visit || a.assigned_at || '')));
  res.json(rows.map((p) => ({ ...p, age: ageOf(p.dob) })));
});

// ---------- Lab test requests ----------
r.post('/test-requests', async (req, res) => {
  const data = z.object({
    patient_id: z.coerce.number().int().positive(),
    lab_id: z.coerce.number().int().positive(),
    test_type: z.enum(LAB_SERVICES),
    prescription_text: z.string().trim().min(3).max(1000),
  }).parse(req.body);
  await assertClinicalAccess(req, data.patient_id);
  const lab = await Laboratory.findOne({ id: data.lab_id, status: { $in: ['active', 'approved'] } }).lean();
  if (!lab) throw new HttpError(400, 'Selected laboratory is not available');
  const labServices = lab.services?.length ? lab.services : LAB_SERVICES;
  if (!labServices.includes(data.test_type)) throw new HttpError(400, `Selected laboratory does not offer ${data.test_type}`);
  const d = req.user.doctor;
  const id = await insert(TestRequest, {
    patient_id: data.patient_id, doctor_id: d.id, hospital_id: d.hospital_id, lab_id: lab.id,
    test_type: data.test_type, prescription_text: data.prescription_text, status: 'pending',
  });
  await audit(req, 'TEST_REQUESTED', {
    entity: 'test_request', entityId: id, patientId: data.patient_id,
    details: { test_type: data.test_type, lab_id: lab.id, lab: lab.name },
  });
  const labUsers = await User.find({ role: 'lab', lab_id: lab.id, status: 'active' }).select('id').lean();
  for (const u of labUsers) {
    await notify(u.id, { type: 'info', title: 'New test request', body: `Dr. ${req.user.name} requested a ${data.test_type}. Open Requested Tests to view the prescription.`, link: '/lab/requests' });
  }
  const p = await Patient.findOne({ id: data.patient_id }).select('user_id').lean();
  await notify(p?.user_id, { type: 'info', title: 'Lab test ordered', body: `Dr. ${req.user.name} ordered a ${data.test_type} at ${lab.name}. Visit ${lab.name} with your health card.`, link: '/patient/records' });
  res.status(201).json({ id, lab_id: lab.id, lab_name: lab.name });
});

r.get('/test-requests', async (req, res) => {
  const q = z.object({ patient_id: z.coerce.number().int().positive().optional() }).parse(req.query);
  if (q.patient_id) await assertClinicalAccess(req, q.patient_id);
  const filter = q.patient_id ? { patient_id: q.patient_id } : { doctor_id: req.user.doctor.id };
  const rows = await TestRequest.find(filter).sort({ id: -1 }).limit(100).lean();
  const patients = await Patient.find({ id: { $in: [...new Set(rows.map((r) => r.patient_id))] } }).lean();
  const users = await loadUsers(patients.map((p) => p.user_id));
  const labs = await Laboratory.find({ id: { $in: [...new Set(rows.map((r) => r.lab_id).filter(Boolean))] } }).select('id name').lean();
  const pMap = new Map(patients.map((p) => [p.id, p]));
  const lMap = new Map(labs.map((l) => [l.id, l]));
  res.json(rows.map((t) => ({
    ...t,
    patient_name: users.get(pMap.get(t.patient_id)?.user_id)?.name ?? null,
    health_id: pMap.get(t.patient_id)?.health_id ?? null,
    lab_name: lMap.get(t.lab_id)?.name ?? null,
  })));
});

r.get('/dashboard', async (req, res) => {
  const d = req.user.doctor;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const monthStart = `${monthKey()}-01`;
  const elevenAgo = new Date();
  elevenAgo.setUTCDate(1);
  elevenAgo.setUTCMonth(elevenAgo.getUTCMonth() - 11);
  const start11 = `${monthKey(elevenAgo)}-01`;

  const [hospital, activePatients, pendingRequests, encountersThisMonth, todayAppointments, emergencyAccesses, assignedPatients, pendingTests] = await Promise.all([
    Hospital.findOne({ id: d.hospital_id }).select('name city').lean(),
    Consent.distinct('patient_id', { doctor_id: d.id, status: 'approved', $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }] }),
    Consent.countDocuments({ doctor_id: d.id, status: 'pending' }),
    Encounter.countDocuments({ doctor_id: d.id, date: { $gte: monthStart } }),
    Appointment.countDocuments({ doctor_id: d.id, date: today, status: 'confirmed' }),
    Consent.countDocuments({ doctor_id: d.id, emergency: true }),
    Assignment.countDocuments({ doctor_id: d.id, status: 'active' }),
    TestRequest.countDocuments({ doctor_id: d.id, status: { $in: ['pending', 'in_progress'] } }),
  ]);

  const apts = await Appointment.find({ doctor_id: d.id, status: 'confirmed', date: { $gte: today } }).sort({ date: 1, time: 1 }).limit(8).lean();
  const aptPatients = await Patient.find({ id: { $in: [...new Set(apts.map((a) => a.patient_id))] } }).lean();
  const aptUsers = await loadUsers(aptPatients.map((p) => p.user_id));
  const pMap = new Map(aptPatients.map((p) => [p.id, p]));

  const recent = await Encounter.find({ doctor_id: d.id }).sort({ date: -1, id: -1 }).limit(6).lean();
  const recentPatients = await Patient.find({ id: { $in: [...new Set(recent.map((e) => e.patient_id))] } }).lean();
  const recentUsers = await loadUsers(recentPatients.map((p) => p.user_id));
  const rpMap = new Map(recentPatients.map((p) => [p.id, p]));

  const activity = await Encounter.aggregate([
    { $match: { doctor_id: d.id, date: { $gte: start11 } } },
    { $group: { _id: { $substrBytes: ['$date', 0, 7] }, visits: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  res.json({
    doctor: { ...d, name: req.user.name, hospital },
    stats: {
      activePatients: activePatients.length,
      pendingRequests,
      encountersThisMonth,
      todayAppointments,
      emergencyAccesses,
      assignedPatients,
      pendingTests,
    },
    appointments: apts.map((a) => {
      const p = pMap.get(a.patient_id);
      return { ...a, patient_name: p ? aptUsers.get(p.user_id)?.name ?? null : null, health_id: p?.health_id ?? null };
    }),
    recentEncounters: recent.map((e) => {
      const p = rpMap.get(e.patient_id);
      return { id: e.id, date: e.date, type: e.type, diagnosis: e.diagnosis, patient_id: e.patient_id, patient_name: p ? recentUsers.get(p.user_id)?.name ?? null : null };
    }),
    activity: activity.map((a) => ({ month: a._id, visits: a.visits })),
  });
});

export default r;