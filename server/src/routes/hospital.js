import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'node:path';
import {
  Hospital, User, Doctor, Patient, Encounter, Appointment, Consent, AuditLog, Assignment, Document, TestRequest, HospitalPatient,
  Condition, Allergy, Medication, Immunization, Procedure, Lab, Review, Notification, Blob,
  HOSPITAL_SERVICES, insert, update,
} from '../db.js';
import { authenticate, requireRole, HttpError, getPatientOr404, hospitalHasPatient } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { createPatient, createDoctor } from './auth.js';
import { loadUsers, lastVisitMap } from '../store.js';
import { ageOf } from '../ai.js';
import { resolvePatientId } from '../lookup.js';
import { generateHealthId, randomToken, decrypt, sha256 } from '../crypto.js';
import { saveBufferDoc, readEncryptedBlob } from '../files.js';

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
      duty_status: d.duty_status || 'available',
      encounters: countMap.get(d.id) ?? 0,
    };
  });
  rows.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(a.name).localeCompare(String(b.name)));
  res.json(rows);
});

async function buildDoctorWorkspace(doctor, h) {
  const du = await User.findOne({ id: doctor.user_id, role: 'doctor', hospital_id: h }).select('id name email phone status last_login created_at').lean();
  if (!du) return null;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const monthStart = `${monthKey()}-01`;
  const start11 = startOfMonthsAgo(11);
  const hospital = await Hospital.findOne({ id: h }).select('id name city state type code').lean();

  const [activePatients, pendingRequests, encountersThisMonth, todayAppointments, emergencyAccesses, assignedPatients, pendingTests] = await Promise.all([
    Consent.distinct('patient_id', { doctor_id: doctor.id, status: 'approved', $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }] }),
    Consent.countDocuments({ doctor_id: doctor.id, status: 'pending' }),
    Encounter.countDocuments({ doctor_id: doctor.id, date: { $gte: monthStart } }),
    Appointment.countDocuments({ doctor_id: doctor.id, date: today, status: 'confirmed' }),
    Consent.countDocuments({ doctor_id: doctor.id, emergency: true }),
    Assignment.countDocuments({ doctor_id: doctor.id, status: 'active' }),
    TestRequest.countDocuments({ doctor_id: doctor.id, status: { $in: ['pending', 'in_progress'] } }),
  ]);

  const apts = await Appointment.find({ doctor_id: doctor.id, status: 'confirmed', date: { $gte: today } }).sort({ date: 1, time: 1 }).limit(8).lean();
  const aptPatients = await Patient.find({ id: { $in: [...new Set(apts.map((a) => a.patient_id))] } }).lean();
  const aptUsers = await loadUsers(aptPatients.map((p) => p.user_id));
  const pMap = new Map(aptPatients.map((p) => [p.id, p]));

  const recent = await Encounter.find({ doctor_id: doctor.id, hospital_id: h }).sort({ date: -1, id: -1 }).limit(6).lean();
  const recentPatients = await Patient.find({ id: { $in: [...new Set(recent.map((e) => e.patient_id))] } }).lean();
  const recentUsers = await loadUsers(recentPatients.map((p) => p.user_id));
  const rpMap = new Map(recentPatients.map((p) => [p.id, p]));

  const activity = await Encounter.aggregate([
    { $match: { doctor_id: doctor.id, date: { $gte: start11 } } },
    { $group: { _id: { $substrBytes: ['$date', 0, 7] }, visits: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return {
    doctor: { ...doctor, name: du.name, email: du.email, phone: du.phone, status: du.status, last_login: du.last_login, user_created_at: du.created_at, hospital },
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
      return { id: e.id, date: e.date, type: e.type, diagnosis: e.diagnosis, patient_id: e.patient_id, patient_name: p ? recentUsers.get(p.user_id)?.name ?? null : null, health_id: p?.health_id ?? null };
    }),
    activity: activity.map((a) => ({ month: a._id, visits: a.visits })),
  };
}

// Hospital-admin view of a doctor's workspace (dashboard, appointments, recent consultations).
r.get('/doctors/:doctorId/dashboard', async (req, res) => {
  const h = req.user.hospital_id;
  const doctor = await Doctor.findOne({ id: Number(req.params.doctorId), hospital_id: h }).lean();
  if (!doctor) throw new HttpError(404, 'Doctor not found at this hospital');
  const data = await buildDoctorWorkspace(doctor, h);
  if (!data) throw new HttpError(404, 'Doctor account not found');
  await audit(req, 'DOCTOR_WORKSPACE_VIEWED', { entity: 'doctor', entityId: doctor.id, details: { doctor: data.doctor.name }, hospitalId: h });
  res.json(data);
});

// All doctor workspaces at the hospital in one payload (no manual doctor selection).
r.get('/doctors-dashboard', async (req, res) => {
  const h = req.user.hospital_id;
  const doctors = await Doctor.find({ hospital_id: h }).lean();
  const rows = (await Promise.all(doctors.map((d) => buildDoctorWorkspace(d, h)))).filter(Boolean);
  rows.sort((a, b) => String(a.doctor.name || '').localeCompare(String(b.doctor.name || '')));
  await audit(req, 'DOCTOR_WORKSPACES_VIEWED', { entity: 'hospital', entityId: h, details: { doctors: rows.length }, hospitalId: h });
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
  const body = z.object({
    status: z.enum(['active', 'suspended', 'rejected']).optional(),
    duty_status: z.enum(['available', 'on_duty', 'off_duty']).optional(),
  }).parse(req.body);
  if (!body.status && !body.duty_status) throw new HttpError(400, 'Nothing to update');
  const u = await User.findOne({ id: Number(req.params.userId), role: 'doctor', hospital_id: req.user.hospital_id }).select('id name').lean();
  if (!u) throw new HttpError(404, 'Doctor not found');
  const d = await Doctor.findOne({ user_id: u.id, hospital_id: req.user.hospital_id }).select('id').lean();
  if (!d) throw new HttpError(404, 'Doctor profile not found');
  if (body.duty_status) {
    await update(Doctor, d.id, { duty_status: body.duty_status });
    await audit(req, 'DOCTOR_DUTY_UPDATED', { entity: 'doctor', entityId: d.id, details: { name: u.name, duty_status: body.duty_status } });
  }
  if (body.status) {
    const { status } = body;
    await update(User, u.id, { status });
    if (status !== 'active') {
      await Consent.updateMany({ doctor_id: d.id, status: { $in: ['approved', 'pending'] } }, { $set: { status: 'revoked', decided_at: new Date().toISOString() } });
    }
    await audit(req, `DOCTOR_${status.toUpperCase()}`, { entity: 'user', entityId: u.id, details: { name: u.name } });
    if (status === 'active') await notify(u.id, { type: 'success', title: 'Account verified', body: 'Your license has been verified. Welcome aboard!' });
  }
  res.json({ ok: true });
});

r.delete('/doctors/:userId', async (req, res) => {
  const h = req.user.hospital_id;
  const u = await User.findOne({ id: Number(req.params.userId), role: 'doctor', hospital_id: h }).select('id name').lean();
  if (!u) throw new HttpError(404, 'Doctor not found');
  const d = await Doctor.findOne({ user_id: u.id, hospital_id: h }).lean();
  if (!d) throw new HttpError(404, 'Doctor profile not found');
  const now = new Date().toISOString();
  await Promise.all([
    Assignment.deleteMany({ doctor_id: d.id }),
    Consent.updateMany({ doctor_id: d.id, status: { $in: ['approved', 'pending'] } }, { $set: { status: 'revoked', decided_at: now } }),
    Appointment.updateMany({ doctor_id: d.id, status: { $in: ['requested', 'confirmed'] } }, { $set: { doctor_id: null } }),
    Doctor.deleteOne({ id: d.id }),
    User.deleteOne({ id: u.id }),
  ]);
  await audit(req, 'DOCTOR_DELETED', { entity: 'user', entityId: u.id, details: { name: u.name, doctor_id: d.id, specialization: d.specialization }, hospitalId: h });
  res.json({ ok: true });
});

// Front-desk walk-in registration for patients without a smartphone; same profile fields as patient self-registration.
r.post('/patients', async (req, res) => {
  const opt = (s) => s.optional().or(z.literal('').transform(() => undefined));
  const data = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128)
      .regex(/[A-Za-z]/, 'Password needs a letter')
      .regex(/\d/, 'Password needs a number')
      .optional(),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth required'),
    gender: z.enum(['Male', 'Female', 'Other']),
    blood_group: opt(z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])),
    photo: z
      .string({ error: 'Patient photo is required' })
      .max(600000)
      .regex(/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/, 'Photo must be a PNG, JPEG or WebP image'),
    address: opt(z.string().max(300)), city: opt(z.string().max(80)), state: opt(z.string().max(80)),
    height_cm: z.coerce.number().min(30).max(260).optional().or(z.literal('').transform(() => undefined)),
    weight_kg: z.coerce.number().min(1).max(400).optional().or(z.literal('').transform(() => undefined)),
    emergency_name: opt(z.string().max(100)),
    emergency_phone: opt(z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number')),
    emergency_relation: opt(z.string().max(50)),
  }).parse(req.body);
  const password = data.password || tempPassword();
  const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? undefined : v]));
  const { patientId, healthId, userId } = await createPatient({ ...clean, password }, req.user.hospital_id);
  await audit(req, 'PATIENT_REGISTERED_WALKIN', { entity: 'patient', entityId: patientId, patientId, details: { healthId } });
  await notify(userId, { type: 'success', title: 'Welcome to MedNexus', body: `Registered at your hospital. Health ID ${healthId}. Sign in with the password set at registration.` });
  const p = await Patient.findOne({ id: patientId }).select('qr_token').lean();
  res.status(201).json({ id: patientId, healthId, password, qr_token: p.qr_token, name: data.name, dob: data.dob, gender: data.gender, blood_group: data.blood_group, photo: data.photo });
});

r.get('/patients', async (req, res) => {
  const h = req.user.hospital_id;
  const [encIds, apptIds, scans] = await Promise.all([
    Encounter.distinct('patient_id', { hospital_id: h }),
    Appointment.distinct('patient_id', { hospital_id: h }),
    HospitalPatient.find({ hospital_id: h }).lean(),
  ]);
  const scanMap = new Map(scans.filter((s) => !s.hidden).map((s) => [s.patient_id, s]));
  const hiddenIds = scans.filter((s) => s.hidden).map((s) => s.patient_id);
  const patients = await Patient.find({
    $or: [
      { registered_by_hospital: h },
      { id: { $in: encIds } },
      { id: { $in: apptIds } },
      { id: { $in: scans.filter((s) => !s.hidden).map((s) => s.patient_id) } },
    ],
    ...(hiddenIds.length ? { id: { $nin: hiddenIds } } : {}),
  }).lean();
  const users = await loadUsers([...new Set(patients.map((p) => p.user_id))]);
  const lastVisits = await lastVisitMap(patients.map((p) => p.id), { hospital_id: h });
  const assignments = await Assignment.find({ hospital_id: h, status: 'active', patient_id: { $in: patients.map((p) => p.id) } }).lean();
  const docIds = [...new Set(assignments.map((a) => a.doctor_id))];
  const doctors = await Doctor.find({ id: { $in: docIds } }).lean();
  const doctorUsers = await loadUsers(doctors.map((d) => d.user_id));
  const doctorName = new Map(doctors.map((d) => [d.id, doctorUsers.get(d.user_id)?.name ?? null]));
  const assignMap = new Map();
  for (const a of assignments) {
    if (!assignMap.has(a.patient_id)) assignMap.set(a.patient_id, []);
    assignMap.get(a.patient_id).push({ doctor_id: a.doctor_id, name: doctorName.get(a.doctor_id) ?? null, created_at: a.created_at });
  }
  const rows = patients.map((p) => {
    const u = users.get(p.user_id) || {};
    const scan = scanMap.get(p.id);
    return {
      id: p.id, health_id: p.health_id, dob: p.dob, gender: p.gender, blood_group: p.blood_group, city: p.city,
      created_at: p.created_at, name: u.name ?? null, phone: u.phone ?? null, email: u.email ?? null,
      registered_here: p.registered_by_hospital === h,
      scanned_here: !!scan, last_scanned_at: scan?.last_scanned_at ?? null,
      incomplete: !!p.incomplete, emergency: !!p.emergency, linked_to: p.linked_to ?? null,
      assigned_doctors: assignMap.get(p.id) || [],
      last_visit: lastVisits.get(p.id) ?? null,
      age: ageOf(p.dob),
    };
  });
  rows.sort((a, b) => String(b.last_scanned_at || b.created_at || '').localeCompare(String(a.last_scanned_at || a.created_at || '')));
  res.json(rows);
});

// ---------- Remove patient from the hospital's list ----------
// Patients registered by this hospital are deleted completely; patients only seen or scanned here are hidden from this hospital's list.
r.delete('/patients/:id', async (req, res) => {
  const h = req.user.hospital_id;
  const pid = Number(req.params.id);
  const p = await Patient.findOne({ id: pid }).lean();
  if (!p) throw new HttpError(404, 'Patient not found');
  if (!(await hospitalHasPatient(h, pid))) throw new HttpError(403, 'This patient is not registered or scanned at your hospital');

  if (p.registered_by_hospital === h) {
    const docs = await Document.find({ patient_id: pid }).select('storage_name').lean();
    const storageNames = docs.map((d) => d.storage_name).filter(Boolean);
    await Promise.all([
      Condition.deleteMany({ patient_id: pid }),
      Allergy.deleteMany({ patient_id: pid }),
      Medication.deleteMany({ patient_id: pid }),
      Immunization.deleteMany({ patient_id: pid }),
      Procedure.deleteMany({ patient_id: pid }),
      Lab.deleteMany({ patient_id: pid }),
      Encounter.deleteMany({ patient_id: pid }),
      Document.deleteMany({ patient_id: pid }),
      storageNames.length ? Blob.deleteMany({ storage_name: { $in: storageNames } }) : null,
      Consent.deleteMany({ patient_id: pid }),
      Appointment.deleteMany({ patient_id: pid }),
      Assignment.deleteMany({ patient_id: pid }),
      TestRequest.deleteMany({ patient_id: pid }),
      Review.deleteMany({ patient_id: pid }),
      HospitalPatient.deleteMany({ patient_id: pid }),
      Notification.deleteMany({ user_id: p.user_id }),
    ]);
    await Patient.deleteOne({ id: pid });
    if (p.user_id) await User.deleteOne({ id: p.user_id });
    await audit(req, 'PATIENT_DELETED', { entity: 'patient', entityId: pid, patientId: pid, hospitalId: h, details: { healthId: p.health_id, mode: 'full' } });
    return res.json({ ok: true, mode: 'deleted' });
  }

  const existing = await HospitalPatient.findOne({ hospital_id: h, patient_id: pid }).lean();
  if (existing) await update(HospitalPatient, existing.id, { hidden: true });
  else await insert(HospitalPatient, { hospital_id: h, patient_id: pid, scanned_by: req.user.id, hidden: true, last_scanned_at: new Date().toISOString() });
  await Assignment.updateMany({ hospital_id: h, patient_id: pid, status: 'active' }, { $set: { status: 'removed', updated_at: new Date().toISOString() } });
  await audit(req, 'PATIENT_REMOVED', { entity: 'patient', entityId: pid, patientId: pid, hospitalId: h, details: { healthId: p.health_id, mode: 'hidden_from_hospital_list' } });
  res.json({ ok: true, mode: 'removed' });
});

// ---------- Emergency (temporary) patient entry ----------
r.post('/patients/emergency', async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/),
    gender: z.enum(['Male', 'Female', 'Other', 'Unknown']).default('Unknown'),
    blood_group: z.string().trim().max(4).optional(),
  }).parse(req.body);
  const digits = data.phone.replace(/\D/g, '').slice(-10);
  if (digits.length === 10) {
    const phoneRe = new RegExp(digits.split('').join('\\D*'));
    const nameRe = new RegExp(`^${data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const dupUser = await User.findOne({ role: 'patient', name: nameRe, phone: phoneRe }).select('id name').lean();
    if (dupUser) {
      const dupPatient = await Patient.findOne({ user_id: dupUser.id }).select('id health_id incomplete').lean();
      throw new HttpError(409, `A matching patient already exists: ${dupUser.name}${dupPatient ? ` (${dupPatient.health_id})` : ''}. Scan their card instead of creating a new record.`);
    }
  }
  const email = `emergency.${Date.now()}.${crypto.randomInt(1000, 9999)}@mednexus.local`;
  const userId = await insert(User, {
    role: 'patient', email, password_hash: bcrypt.hashSync(randomToken(18), 10),
    name: data.name, phone: data.phone, status: 'incomplete',
  });
  let healthId;
  do healthId = generateHealthId();
  while (await Patient.findOne({ health_id: healthId }));
  const patientId = await insert(Patient, {
    user_id: userId, health_id: healthId, qr_token: randomToken(),
    gender: data.gender === 'Unknown' ? 'Other' : data.gender,
    blood_group: data.blood_group || undefined,
    incomplete: true, emergency: true, registered_by_hospital: req.user.hospital_id,
  });
  await audit(req, 'EMERGENCY_PATIENT_REGISTERED', {
    entity: 'patient', entityId: patientId, patientId, emergency: true,
    details: { healthId, name: data.name, incomplete: true },
  });
  res.status(201).json({ id: patientId, health_id: healthId, name: data.name, phone: data.phone, incomplete: true });
});

// Link a temporary emergency record to the real patient so the file is not duplicated.
r.post('/patients/:id/link', async (req, res) => {
  const em = await Patient.findOne({ id: Number(req.params.id), registered_by_hospital: req.user.hospital_id, incomplete: true }).lean();
  if (!em) throw new HttpError(404, 'Incomplete patient record not found');
  const { health_id } = z.object({ health_id: z.string().trim().min(4) }).parse(req.body);
  const targetId = await resolvePatientId(health_id);
  if (targetId === em.id) throw new HttpError(400, 'A record cannot be linked to itself');
  const target = await getPatientOr404(targetId);
  await Assignment.updateMany({ patient_id: em.id, status: 'active' }, { $set: { patient_id: targetId, updated_at: new Date().toISOString() } });
  await update(Patient, em.id, { incomplete: false, linked_to: targetId });
  await audit(req, 'PATIENT_LINKED', {
    entity: 'patient', entityId: em.id, patientId: targetId, emergency: true,
    details: { emergencyPatientId: em.id, linkedTo: targetId, targetHealthId: target.health_id },
  });
  res.json({ ok: true, linked_to: { id: target.id, name: target.name, health_id: target.health_id } });
});

// ---------- Patient card scan & doctor assignment (front desk) ----------
async function rememberHospitalPatient(hospitalId, patientId, userId) {
  const now = new Date().toISOString();
  const existing = await HospitalPatient.findOne({ hospital_id: hospitalId, patient_id: patientId }).lean();
  if (existing) await update(HospitalPatient, existing.id, { last_scanned_at: now, scanned_by: userId, hidden: false });
  else await insert(HospitalPatient, { hospital_id: hospitalId, patient_id: patientId, scanned_by: userId, last_scanned_at: now, hidden: false });
}

r.get('/scan', async (req, res) => {
  const pid = await resolvePatientId(req.query.q);
  const full = await getPatientOr404(pid);
  const h = req.user.hospital_id;
  await rememberHospitalPatient(h, pid, req.user.id);
  await audit(req, 'PATIENT_LOOKUP', { entity: 'patient', entityId: pid, patientId: pid, hospitalId: h, details: { mode: 'front_desk_scan' } });
  const [lastVisits, assignments, pendingTests] = await Promise.all([
    lastVisitMap([pid], { hospital_id: h }),
    Assignment.find({ patient_id: pid, hospital_id: h, status: 'active' }).lean(),
    TestRequest.countDocuments({ patient_id: pid, status: { $in: ['pending', 'in_progress'] } }),
  ]);
  const doctors = await Doctor.find({ id: { $in: assignments.map((a) => a.doctor_id) } }).lean();
  const doctorUsers = await loadUsers(doctors.map((d) => d.user_id));
  res.json({
    id: full.id, name: full.name, health_id: full.health_id, age: ageOf(full.dob), gender: full.gender,
    blood_group: full.blood_group, city: full.city, photo: full.photo ?? null,
    phone: full.phone, email: full.email,
    incomplete: !!full.incomplete, emergency: !!full.emergency, linked_to: full.linked_to ?? null,
    last_visit_here: lastVisits.get(pid) ?? null,
    pending_tests: pendingTests,
    assigned_to: assignments.map((a) => {
      const d = doctors.find((x) => x.id === a.doctor_id);
      return { doctor_id: a.doctor_id, name: doctorUsers.get(d?.user_id)?.name ?? null, specialization: d?.specialization ?? null, created_at: a.created_at };
    }),
  });
});

r.post('/assign', async (req, res) => {
  const { q, doctor_id } = z.object({ q: z.string().trim().min(1), doctor_id: z.coerce.number().int().positive() }).parse(req.body);
  const h = req.user.hospital_id;
  const pid = await resolvePatientId(q);
  await rememberHospitalPatient(h, pid, req.user.id);
  const doctor = await Doctor.findOne({ id: doctor_id, hospital_id: h }).lean();
  if (!doctor) throw new HttpError(404, 'Doctor not found at this hospital');
  const docUser = await User.findOne({ id: doctor.user_id, role: 'doctor', status: 'active' }).select('id name').lean();
  if (!docUser) throw new HttpError(400, 'This doctor is not active');
  const existing = await Assignment.findOne({ patient_id: pid, doctor_id: doctor_id, hospital_id: h, status: 'active' }).lean();
  if (existing) await update(Assignment, existing.id, { updated_at: new Date().toISOString() });
  else await insert(Assignment, { patient_id: pid, doctor_id: doctor_id, hospital_id: h, assigned_by: req.user.id, status: 'active' });
  const p = await getPatientOr404(pid);
  await audit(req, 'PATIENT_ASSIGNED', {
    entity: 'patient', entityId: pid, patientId: pid, hospitalId: h,
    details: { doctor_id, doctor_name: docUser.name, healthId: p.health_id, already: !!existing },
  });
  await notify(docUser.id, {
    type: 'info', title: 'Patient assigned to you',
    body: `${p.name} (${p.health_id}) was assigned to you by the ${req.user.name} front desk. Request record consent if you need their history.`,
    link: '/doctor/patients',
  });
  res.json({ ok: true, patient: { id: p.id, name: p.name, health_id: p.health_id }, doctor: { id: doctor.id, name: docUser.name, specialization: doctor.specialization }, already: !!existing });
});

// ---------- Hospital profile, services, privacy and license documents ----------
r.get('/profile', async (req, res) => {
  const h = await Hospital.findOne({ id: req.user.hospital_id }).select({ _id: 0 }).lean();
  if (!h) throw new HttpError(404, 'Hospital not found');
  const docs = await Document.find({ hospital_id: h.id, patient_id: null }).sort({ created_at: -1 }).select({ _id: 0, id: 1, title: 1, filename: 1, mime: 1, size: 1, created_at: 1, category: 1 }).lean();
  res.json({ ...h, documents: docs });
});

r.put('/services', async (req, res) => {
  const { services } = z.object({ services: z.array(z.enum(HOSPITAL_SERVICES)).min(1).max(HOSPITAL_SERVICES.length) }).parse(req.body);
  await update(Hospital, req.user.hospital_id, { services });
  await audit(req, 'HOSPITAL_SERVICES_UPDATED', { entity: 'hospital', entityId: req.user.hospital_id, hospitalId: req.user.hospital_id, details: { services } });
  res.json({ ok: true, services });
});

r.put('/privacy', async (req, res) => {
  const { doctor_view_phone } = z.object({ doctor_view_phone: z.coerce.boolean() }).parse(req.body);
  await update(Hospital, req.user.hospital_id, { privacy: { doctor_view_phone } });
  await audit(req, 'HOSPITAL_PRIVACY_UPDATED', { entity: 'hospital', entityId: req.user.hospital_id, hospitalId: req.user.hospital_id, details: { doctor_view_phone } });
  res.json({ ok: true, privacy: { doctor_view_phone } });
});

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new HttpError(400, 'Only PDF, JPG, PNG or WEBP files are allowed'), ok);
  },
});

r.post('/documents', docUpload.single('file'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'File is required');
  const meta = z.object({ title: z.string().trim().min(2).max(150).default('Hospital document') }).parse(req.body);
  const id = await saveBufferDoc(req.file.buffer, {
    hospital_id: req.user.hospital_id, uploaded_by: req.user.id, patient_id: null,
    category: 'license', title: meta.title, doc_date: new Date().toISOString().slice(0, 10),
    filename: path.basename(req.file.originalname), mime: req.file.mimetype,
  });
  await audit(req, 'HOSPITAL_DOCUMENT_UPLOADED', { entity: 'document', entityId: id, hospitalId: req.user.hospital_id, details: { title: meta.title } });
  res.status(201).json({ id });
});

r.get('/documents', async (req, res) => {
  const docs = await Document.find({ hospital_id: req.user.hospital_id, patient_id: null }).sort({ created_at: -1 }).select('id title filename mime size created_at category').lean();
  res.json(docs);
});

r.get('/documents/:docId', async (req, res) => {
  const d = await Document.findOne({ id: Number(req.params.docId), hospital_id: req.user.hospital_id, patient_id: null }).lean();
  if (!d) throw new HttpError(404, 'Document not found');
  const buf = decrypt(await readEncryptedBlob(d.storage_name), d.iv, d.tag);
  if (sha256(buf) !== d.sha256) throw new HttpError(500, 'Document integrity check failed');
  await audit(req, 'DOCUMENT_VIEWED', { entity: 'document', entityId: d.id, hospitalId: req.user.hospital_id });
  res.setHeader('Content-Type', d.mime);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(d.filename)}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(buf);
});

r.get('/audit', async (req, res) => {
  const q = z.object({ emergency: z.string().optional(), limit: z.coerce.number().int().min(1).max(2000).default(500) }).parse(req.query);
  const filter = { hospital_id: req.user.hospital_id };
  if (q.emergency === '1') filter.$or = [{ emergency: true }, { action: /^EMERGENCY_/ }];
  const rows = await AuditLog.find(filter).sort({ id: -1 }).limit(q.limit).lean();
  const patients = await Patient.find({ id: { $in: [...new Set(rows.map((a) => a.patient_id).filter(Boolean))] } }).lean();
  const users = await loadUsers([...new Set(patients.map((p) => p.user_id))]);
  const pMap = new Map(patients.map((p) => [p.id, p]));
  res.json(rows.map((a) => {
    const p = pMap.get(a.patient_id);
    return { ...a, patient_name: p ? users.get(p.user_id)?.name ?? null : null };
  }));
});

export default r;
