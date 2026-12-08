import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { Hospital, User, Doctor, Patient, Encounter, Appointment, Consent, AuditLog, update } from '../db.js';
import { authenticate, requireRole, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { createPatient, createDoctor } from './auth.js';
import { loadUsers, lastVisitMap } from '../store.js';
import { ageOf } from '../ai.js';

const r = Router();
r.use(authenticate, requireRole('hospital_admin'));

const tempPassword = () => 'Mnx@' + crypto.randomInt(100000, 999999);
const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
const startOfMonthsAgo = (n) => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return `${monthKey(d)}-01`;
};

r.get('/dashboard', async (req, res) => {
  const h = req.user.hospital_id;
  const start11 = startOfMonthsAgo(11);
  const [hospital, doctors, pendingDoctors, encounters, pendingAppointments, emergencyAccesses, served, visitsByMonth, visitsByType, topDiagnoses] = await Promise.all([
    Hospital.findOne({ id: h }).lean(),
    User.countDocuments({ role: 'doctor', hospital_id: h, status: 'active' }),
    User.countDocuments({ role: 'doctor', hospital_id: h, status: 'pending' }),
    Encounter.countDocuments({ hospital_id: h }),
    Appointment.countDocuments({ hospital_id: h, status: 'requested' }),
    Consent.countDocuments({ hospital_id: h, emergency: true }),
    Encounter.distinct('patient_id', { hospital_id: h }),
    Encounter.aggregate([
      { $match: { hospital_id: h, date: { $gte: start11 } } },
      { $group: { _id: { $substrBytes: ['$date', 0, 7] }, visits: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Encounter.aggregate([{ $match: { hospital_id: h } }, { $group: { _id: '$type', value: { $sum: 1 } } }, { $sort: { value: -1 } }]),
    Encounter.aggregate([
      { $match: { hospital_id: h, diagnosis: { $nin: [null, ''] } } },
      { $group: { _id: '$diagnosis', value: { $sum: 1 } } },
      { $sort: { value: -1 } },
      { $limit: 6 },
    ]),
  ]);
  res.json({
    hospital,
    stats: { doctors, pendingDoctors, patientsServed: served.length, encounters, pendingAppointments, emergencyAccesses },
    visitsByMonth: visitsByMonth.map((v) => ({ month: v._id, visits: v.visits })),
    visitsByType: visitsByType.map((v) => ({ name: v._id, value: v.value })),
    topDiagnoses: topDiagnoses.map((v) => ({ name: v._id, value: v.value })),
  });
});

r.get('/doctors', async (req, res) => {
  const doctors = await Doctor.find({ hospital_id: req.user.hospital_id }).lean();
  const users = await loadUsers([...new Set(doctors.map((d) => d.user_id))]);
  const counts = await Encounter.aggregate([
    { $match: { doctor_id: { $in: doctors.map((d) => d.id) } } },
    { $group: { _id: '$doctor_id', n: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id, c.n]));
  const rows = doctors.map((d) => {
    const u = users.get(d.user_id) || {};
    return {
      user_id: d.user_id, name: u.name, email: u.email, phone: u.phone, status: u.status,
      created_at: u.created_at, last_login: u.last_login,
      id: d.id, specialization: d.specialization, license_no: d.license_no,
      qualification: d.qualification, experience_years: d.experience_years,
      encounters: countMap.get(d.id) ?? 0,
    };
  });
  rows.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(a.name).localeCompare(String(b.name)));
  res.json(rows);
});

r.post('/doctors', async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2), email: z.string().trim().toLowerCase().email(), phone: z.string().trim().min(8),
    specialization: z.string().trim().min(2), license_no: z.string().trim().min(3), qualification: z.string().trim().min(2),
    experience_years: z.coerce.number().int().min(0).default(0),
  }).parse(req.body);
  const password = tempPassword();
  const { userId, doctorId } = await createDoctor({ ...data, password, hospital_id: req.user.hospital_id }, 'active');
  await audit(req, 'DOCTOR_ONBOARDED', { entity: 'doctor', entityId: doctorId, details: { name: data.name, license: data.license_no } });
  await notify(userId, { type: 'success', title: 'Welcome to MedNexus', body: 'Please change your temporary password from Settings.' });
  res.status(201).json({ id: doctorId, email: data.email, tempPassword: password });
});

r.patch('/doctors/:userId', async (req, res) => {
  const { status } = z.object({ status: z.enum(['active', 'suspended', 'rejected']) }).parse(req.body);
  const u = await User.findOne({ id: Number(req.params.userId), role: 'doctor', hospital_id: req.user.hospital_id }).select('id name').lean();
  if (!u) throw new HttpError(404, 'Doctor not found');
  await update(User, u.id, { status });
  if (status !== 'active') {
    const d = await Doctor.findOne({ user_id: u.id }).select('id').lean();
    if (d) await Consent.updateMany({ doctor_id: d.id, status: { $in: ['approved', 'pending'] } }, { $set: { status: 'revoked', decided_at: new Date().toISOString() } });
  }
  await audit(req, `DOCTOR_${status.toUpperCase()}`, { entity: 'user', entityId: u.id, details: { name: u.name } });
  if (status === 'active') await notify(u.id, { type: 'success', title: 'Account verified', body: 'Your license has been verified. Welcome aboard!' });
  res.json({ ok: true });
});

// Front-desk walk-in registration for patients without a smartphone; they receive a Health ID and temporary password.
r.post('/patients', async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    gender: z.enum(['Male', 'Female', 'Other']),
    blood_group: z.string().optional(),
    address: z.string().optional(), city: z.string().optional(), state: z.string().optional(),
    emergency_name: z.string().optional(), emergency_phone: z.string().optional(), emergency_relation: z.string().optional(),
  }).parse(req.body);
  const password = tempPassword();
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? undefined : v]));
  const { patientId, healthId, userId } = await createPatient({ ...clean, password }, req.user.hospital_id);
  await audit(req, 'PATIENT_REGISTERED_WALKIN', { entity: 'patient', entityId: patientId, patientId, details: { healthId } });
  await notify(userId, { type: 'success', title: 'Welcome to MedNexus', body: `Registered at your hospital. Health ID ${healthId}. Please change your temporary password.` });
  const p = await Patient.findOne({ id: patientId }).select('qr_token').lean();
  res.status(201).json({ id: patientId, healthId, tempPassword: password, qr_token: p.qr_token, name: data.name, dob: data.dob, gender: data.gender, blood_group: data.blood_group });
});

r.get('/patients', async (req, res) => {
  const h = req.user.hospital_id;
  const [encIds, apptIds] = await Promise.all([
    Encounter.distinct('patient_id', { hospital_id: h }),
    Appointment.distinct('patient_id', { hospital_id: h }),
  ]);
  const patients = await Patient.find({ $or: [{ registered_by_hospital: h }, { id: { $in: encIds } }, { id: { $in: apptIds } }] })
    .sort({ created_at: -1 }).lean();
  const users = await loadUsers([...new Set(patients.map((p) => p.user_id))]);
  const lastVisits = await lastVisitMap(patients.map((p) => p.id), { hospital_id: h });
  res.json(patients.map((p) => {
    const u = users.get(p.user_id) || {};
    return {
      id: p.id, health_id: p.health_id, dob: p.dob, gender: p.gender, blood_group: p.blood_group, city: p.city,
      created_at: p.created_at, name: u.name ?? null, phone: u.phone ?? null, email: u.email ?? null,
      registered_here: p.registered_by_hospital === h,
      last_visit: lastVisits.get(p.id) ?? null,
      age: ageOf(p.dob),
    };
  }));
});

r.get('/audit', async (req, res) => {
  const rows = await AuditLog.find({ hospital_id: req.user.hospital_id }).sort({ id: -1 }).limit(500).lean();
  const patients = await Patient.find({ id: { $in: [...new Set(rows.map((a) => a.patient_id).filter(Boolean))] } }).lean();
  const users = await loadUsers([...new Set(patients.map((p) => p.user_id))]);
  const pMap = new Map(patients.map((p) => [p.id, p]));
  res.json(rows.map((a) => {
    const p = pMap.get(a.patient_id);
    return { ...a, patient_name: p ? users.get(p.user_id)?.name ?? null : null };
  }));
});

export default r;
