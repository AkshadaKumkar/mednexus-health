import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { User, Patient, Hospital, Doctor, insert, update } from '../db.js';
import { authenticate, signToken, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { generateHealthId, generateHospitalCode, randomToken } from '../crypto.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again later' } });

const password = z.string().min(8, 'Password must be at least 8 characters').max(128).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number');
const email = z.string().trim().toLowerCase().email();
const phone = z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number');
const opt = (s) => s.optional().or(z.literal('').transform(() => undefined));

const patientSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password,
  phone,
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth required'),
  gender: z.enum(['Male', 'Female', 'Other']),
  blood_group: opt(z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])),
  address: opt(z.string().max(300)),
  city: opt(z.string().max(80)),
  state: opt(z.string().max(80)),
  height_cm: z.coerce.number().min(30).max(260).optional().or(z.literal('').transform(() => undefined)),
  weight_kg: z.coerce.number().min(1).max(400).optional().or(z.literal('').transform(() => undefined)),
  emergency_name: opt(z.string().max(100)),
  emergency_phone: opt(phone),
  emergency_relation: opt(z.string().max(50)),
});

async function ensureEmailFree(e) {
  if (await User.findOne({ email: e })) throw new HttpError(409, 'An account with this email already exists');
}

export async function createPatient(data, registeredByHospital = null) {
  await ensureEmailFree(data.email);
  const userId = await insert(User, { role: 'patient', email: data.email, password_hash: bcrypt.hashSync(data.password, 10), name: data.name, phone: data.phone });
  let healthId;
  do healthId = generateHealthId();
  while (await Patient.findOne({ health_id: healthId }));
  const { name, email: _e, password: _p, phone: _ph, ...profile } = data;
  const patientId = await insert(Patient, { ...profile, user_id: userId, health_id: healthId, qr_token: randomToken(), registered_by_hospital: registeredByHospital });
  return { userId, patientId, healthId };
}

r.post('/register/patient', limiter, async (req, res) => {
  const data = patientSchema.parse(req.body);
  const { userId, patientId, healthId } = await createPatient(data);
  const user = await User.findOne({ id: userId }).select('-password_hash').lean();
  req.user = user;
  await audit(req, 'PATIENT_REGISTERED', { entity: 'patient', entityId: patientId, patientId, details: { healthId } });
  await notify(userId, { type: 'success', title: 'Welcome to MedNexus', body: `Your Health ID is ${healthId}. Your digital health card is ready.`, link: '/patient/card' });
  res.status(201).json({ token: signToken(user), user, healthId });
});

const hospitalSchema = z.object({
  hospital: z.object({
    name: z.string().trim().min(3).max(150),
    reg_no: z.string().trim().min(3).max(60),
    type: z.string().trim().max(60).default('Multi-speciality'),
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    phone,
    email,
    beds: z.coerce.number().int().min(0).max(20000).default(0),
  }),
  admin: z.object({ name: z.string().trim().min(2).max(100), email, password, phone }),
});

r.post('/register/hospital', limiter, async (req, res) => {
  const { hospital, admin } = hospitalSchema.parse(req.body);
  await ensureEmailFree(admin.email);
  if (await Hospital.findOne({ reg_no: hospital.reg_no })) throw new HttpError(409, 'A hospital with this registration number already exists');
  const hospitalId = await insert(Hospital, { ...hospital, code: generateHospitalCode(), status: 'pending' });
  const userId = await insert(User, { role: 'hospital_admin', email: admin.email, password_hash: bcrypt.hashSync(admin.password, 10), name: admin.name, phone: admin.phone, status: 'pending', hospital_id: hospitalId });
  await audit({ ip: req.ip, user: { id: userId, role: 'hospital_admin', name: admin.name } }, 'HOSPITAL_REGISTERED', { entity: 'hospital', entityId: hospitalId, hospitalId, details: { name: hospital.name } });
  const supers = await User.find({ role: 'super_admin' }).select('id').lean();
  for (const sa of supers)
    await notify(sa.id, { type: 'warning', title: 'New hospital awaiting approval', body: `${hospital.name}, ${hospital.city}`, link: '/admin/hospitals' });
  res.status(201).json({ message: 'Hospital registration submitted. You can sign in once the MedNexus network administrator approves it.' });
});

const doctorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password,
  phone,
  hospital_id: z.coerce.number().int().positive(),
  specialization: z.string().trim().min(2).max(80),
  license_no: z.string().trim().min(3).max(40),
  qualification: z.string().trim().min(2).max(120),
  experience_years: z.coerce.number().int().min(0).max(70).default(0),
});

export async function createDoctor(data, status) {
  await ensureEmailFree(data.email);
  const h = await Hospital.findOne({ id: Number(data.hospital_id), status: 'approved' }).lean();
  if (!h) throw new HttpError(400, 'Selected hospital is not part of the network');
  if (await Doctor.findOne({ license_no: data.license_no })) throw new HttpError(409, 'This medical license number is already registered');
  const userId = await insert(User, { role: 'doctor', email: data.email, password_hash: bcrypt.hashSync(data.password, 10), name: data.name, phone: data.phone, status, hospital_id: h.id });
  const doctorId = await insert(Doctor, { user_id: userId, hospital_id: h.id, specialization: data.specialization, license_no: data.license_no, qualification: data.qualification, experience_years: data.experience_years });
  return { userId, doctorId, hospital: h };
}

r.post('/register/doctor', limiter, async (req, res) => {
  const data = doctorSchema.parse(req.body);
  const { userId, doctorId, hospital } = await createDoctor(data, 'pending');
  await audit({ ip: req.ip, user: { id: userId, role: 'doctor', name: data.name } }, 'DOCTOR_REGISTERED', { entity: 'doctor', entityId: doctorId, hospitalId: hospital.id });
  const admins = await User.find({ role: 'hospital_admin', hospital_id: hospital.id, status: 'active' }).select('id').lean();
  for (const a of admins)
    await notify(a.id, { type: 'warning', title: 'Doctor awaiting verification', body: `Dr. ${data.name} (${data.specialization}) requested to join.`, link: '/hospital/doctors' });
  res.status(201).json({ message: `Registration submitted. ${hospital.name} will verify your medical license before activation.` });
});

r.post('/login', limiter, async (req, res) => {
  const { email: e, password: p } = z.object({ email, password: z.string().min(1) }).parse(req.body);
  const user = await User.findOne({ email: e }).lean();
  if (!user || !bcrypt.compareSync(p, user.password_hash)) {
    await audit({ ip: req.ip }, 'LOGIN_FAILED', { details: { email: e } });
    throw new HttpError(401, 'Invalid email or password');
  }
  if (user.status === 'pending') throw new HttpError(403, 'Your account is awaiting approval');
  if (user.status !== 'active') throw new HttpError(403, `Your account is ${user.status}. Contact support.`);
  await update(User, user.id, { last_login: new Date().toISOString() });
  req.user = user;
  await audit(req, 'LOGIN', { entity: 'user', entityId: user.id });
  res.json({ token: signToken(user), user: { id: user.id, role: user.role, name: user.name, email: user.email } });
});

r.get('/me', authenticate, async (req, res) => {
  const u = req.user;
  const out = { id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone };
  if (u.hospital_id) out.hospital = await Hospital.findOne({ id: u.hospital_id }).select('id code name city state type').lean();
  if (u.patient) out.patient = u.patient;
  if (u.doctor) out.doctor = u.doctor;
  res.json(out);
});

r.post('/change-password', authenticate, async (req, res) => {
  const { current, next } = z.object({ current: z.string(), next: password }).parse(req.body);
  const row = await User.findOne({ id: req.user.id }).select('password_hash').lean();
  if (!bcrypt.compareSync(current, row.password_hash)) throw new HttpError(400, 'Current password is incorrect');
  await update(User, req.user.id, { password_hash: bcrypt.hashSync(next, 10) });
  await audit(req, 'PASSWORD_CHANGED', { entity: 'user', entityId: req.user.id });
  res.json({ ok: true });
});

export default r;
