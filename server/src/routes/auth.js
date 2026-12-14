import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { User, Patient, Hospital, Doctor, Laboratory, Otp, insert, update, HOSPITAL_SERVICES, LAB_SERVICES } from '../db.js';
import { authenticate, signToken, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { generateHealthId, generateHospitalCode, generateLabCode, randomToken, sha256 } from '../crypto.js';
import { saveDataUrlDoc } from '../files.js';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again later' } });

const password = z.string().min(8, 'Password must be at least 8 characters').max(128).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number');
const email = z.string().trim().toLowerCase().email();
const phone = z.string().trim().regex(/^[+\d][\d\s-]{7,15}$/, 'Invalid phone number');
const opt = (s) => s.optional().or(z.literal('').transform(() => undefined));
const photo = z
  .string()
  .max(600000)
  .regex(/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/, 'Photo must be a PNG, JPEG or WebP image')
  .optional()
  .nullable()
  .or(z.literal('').transform(() => null));
const otpCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP');

const normPhone = (p) => String(p || '').replace(/\D/g, '');
const otpHash = (phoneDigits, code) => sha256(`otp:${phoneDigits}:${code}`);

async function issueOtp(rawPhone, purpose) {
  const phoneDigits = normPhone(rawPhone);
  if (phoneDigits.length < 10) throw new HttpError(400, 'Enter a valid mobile number');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  await Otp.deleteMany({ phone: phoneDigits, purpose });
  await insert(Otp, {
    phone: phoneDigits, code_hash: otpHash(phoneDigits, code), purpose,
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  });
  return { phoneDigits, code };
}

async function consumeOtp(rawPhone, code, purpose) {
  const phoneDigits = normPhone(rawPhone);
  const row = await Otp.findOne({ phone: phoneDigits, purpose }).sort({ id: -1 }).lean();
  if (!row) throw new HttpError(400, 'Request an OTP first');
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await Otp.deleteOne({ id: row.id });
    throw new HttpError(400, 'OTP expired — request a new one');
  }
  if ((row.attempts || 0) >= 5) {
    await Otp.deleteOne({ id: row.id });
    throw new HttpError(429, 'Too many wrong attempts — request a new OTP');
  }
  if (row.code_hash !== otpHash(phoneDigits, String(code).trim())) {
    await update(Otp, row.id, { attempts: (row.attempts || 0) + 1 });
    throw new HttpError(400, 'Incorrect OTP');
  }
  await Otp.deleteOne({ id: row.id });
}

// Mobile OTP: the demo has no SMS gateway, so the code is returned for on-screen display.
r.post('/otp/send', limiter, async (req, res) => {
  const { phone: p, purpose } = z.object({ phone, purpose: z.enum(['register', 'login']).default('login') }).parse(req.body);
  if (purpose === 'login') {
    const digits = normPhone(p);
    const regex = new RegExp('^\\D*' + digits.split('').join('\\D*') + '\\D*$');
    const exists = await User.findOne({ role: 'patient', status: 'active', phone: regex }).select('id').lean();
    if (!exists) throw new HttpError(404, 'No patient account uses this mobile number — please register');
  }
  const { code } = await issueOtp(p, purpose);
  await audit({ ip: req.ip }, 'OTP_SENT', { details: { purpose, phone_last4: normPhone(p).slice(-4) } });
  res.json({ sent: true, expires_in: 300, demo_code: code, note: 'Demo mode: no SMS gateway is connected, so the code is shown here.' });
});

const patientSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  password,
  phone,
  otp_code: otpCode,
  photo,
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
  const { name, email: _e, password: _p, phone: _ph, otp_code: _o, ...profile } = data;
  const patientId = await insert(Patient, { ...profile, user_id: userId, health_id: healthId, qr_token: randomToken(), registered_by_hospital: registeredByHospital });
  return { userId, patientId, healthId };
}

r.post('/register/patient', limiter, async (req, res) => {
  const data = patientSchema.parse(req.body);
  await consumeOtp(data.phone, data.otp_code, 'register');
  const { userId, patientId, healthId } = await createPatient(data);
  const user = await User.findOne({ id: userId }).select('-password_hash -_id').lean();
  req.user = user;
  await audit(req, 'PATIENT_REGISTERED', { entity: 'patient', entityId: patientId, patientId, details: { healthId, mobile_verified: true } });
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
    services: z.array(z.enum(HOSPITAL_SERVICES)).max(8).default([]),
  }),
  admin: z.object({ name: z.string().trim().min(2).max(100), email, password, phone }),
  license_doc: z.string().optional().nullable(),
});

r.post('/register/hospital', limiter, async (req, res) => {
  const { hospital, admin, license_doc } = hospitalSchema.parse(req.body);
  await ensureEmailFree(admin.email);
  if (await Hospital.findOne({ reg_no: hospital.reg_no })) throw new HttpError(409, 'A hospital with this registration number already exists');
  const hospitalId = await insert(Hospital, { ...hospital, code: generateHospitalCode(), status: 'pending' });
  const userId = await insert(User, { role: 'hospital_admin', email: admin.email, password_hash: bcrypt.hashSync(admin.password, 10), name: admin.name, phone: admin.phone, status: 'pending', hospital_id: hospitalId });
  if (license_doc) {
    await saveDataUrlDoc(license_doc, {
      hospital_id: hospitalId, uploaded_by: userId, category: 'license',
      title: `Hospital license — ${hospital.name}`,
    });
  }
  await audit({ ip: req.ip, user: { id: userId, role: 'hospital_admin', name: admin.name } }, 'HOSPITAL_REGISTERED', { entity: 'hospital', entityId: hospitalId, hospitalId, details: { name: hospital.name, services: hospital.services } });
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

const labSchema = z.object({
  lab: z.object({
    name: z.string().trim().min(3).max(150),
    license_no: z.string().trim().min(3).max(60),
    type: z.string().trim().max(60).default('Diagnostic Laboratory'),
    address: z.string().trim().min(5).max(300),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    phone,
    email,
    services: z.array(z.enum(LAB_SERVICES)).min(1, 'Select at least one service').max(4),
  }),
  admin: z.object({ name: z.string().trim().min(2).max(100), email, password, phone }),
  license_doc: z.string().optional().nullable(),
});

r.post('/register/lab', limiter, async (req, res) => {
  const { lab, admin, license_doc } = labSchema.parse(req.body);
  await ensureEmailFree(admin.email);
  if (await Laboratory.findOne({ license_no: lab.license_no })) throw new HttpError(409, 'A laboratory with this license number already exists');
  const labId = await insert(Laboratory, { ...lab, code: generateLabCode(), status: 'pending' });
  const userId = await insert(User, { role: 'lab', email: admin.email, password_hash: bcrypt.hashSync(admin.password, 10), name: lab.name, phone: admin.phone, status: 'pending', lab_id: labId });
  if (license_doc) {
    await saveDataUrlDoc(license_doc, {
      lab_id: labId, uploaded_by: userId, category: 'license',
      title: `Lab license — ${lab.name}`,
    });
  }
  await audit({ ip: req.ip, user: { id: userId, role: 'lab', name: lab.name } }, 'LAB_REGISTERED', { entity: 'lab', entityId: labId, details: { name: lab.name, services: lab.services } });
  const supers = await User.find({ role: 'super_admin' }).select('id').lean();
  for (const sa of supers)
    await notify(sa.id, { type: 'warning', title: 'New laboratory awaiting approval', body: `${lab.name}, ${lab.city}`, link: '/admin/labs' });
  res.status(201).json({ message: 'Laboratory registration submitted. You can sign in once the network administrator approves it.' });
});

// Sign in with email, or with a hospital/lab login ID (code or license number) and password.
r.post('/login', limiter, async (req, res) => {
  const { identifier, email: e, password: p } = z.object({
    identifier: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    password: z.string().min(1),
  }).parse(req.body);
  const ident = String(identifier || e || '').trim();
  if (!ident) throw new HttpError(400, 'Enter your email or login ID');

  let user = await User.findOne({ email: ident.toLowerCase() }).lean();
  let via = 'email';
  if (!user) {
    const upper = ident.toUpperCase();
    const h = await Hospital.findOne({ $or: [{ code: upper }, { reg_no: upper }] }).lean();
    if (h) {
      user = await User.findOne({ role: 'hospital_admin', hospital_id: h.id }).sort({ id: 1 }).lean();
      via = 'hospital_id';
    }
  }
  if (!user) {
    const upper = ident.toUpperCase();
    const lab = await Laboratory.findOne({ $or: [{ code: upper }, { license_no: upper }] }).lean();
    if (lab) {
      user = await User.findOne({ role: 'lab', lab_id: lab.id }).lean();
      via = 'lab_id';
    }
  }
  if (!user || !user.password_hash || !bcrypt.compareSync(p, user.password_hash)) {
    await audit({ ip: req.ip }, 'LOGIN_FAILED', { details: { identifier: ident, via } });
    throw new HttpError(401, 'Invalid login ID or password');
  }
  if (user.status === 'pending') throw new HttpError(403, 'Your account is awaiting approval');
  if (user.status !== 'active') throw new HttpError(403, `Your account is ${user.status}. Contact support.`);
  await update(User, user.id, { last_login: new Date().toISOString() });
  req.user = user;
  await audit(req, 'LOGIN', { entity: 'user', entityId: user.id, details: { via } });
  res.json({ token: signToken(user), user: { id: user.id, role: user.role, name: user.name, email: user.email } });
});

// Patient sign-in with mobile OTP (no password needed).
r.post('/login/otp', limiter, async (req, res) => {
  const { phone: p, code } = z.object({ phone, code: otpCode }).parse(req.body);
  await consumeOtp(p, code, 'login');
  const digits = normPhone(p);
  const regex = new RegExp('^\\D*' + digits.split('').join('\\D*') + '\\D*$');
  const user = await User.findOne({ role: 'patient', phone: regex }).lean();
  if (!user) throw new HttpError(404, 'No patient account uses this mobile number');
  if (user.status !== 'active') throw new HttpError(403, `Your account is ${user.status}. Contact support.`);
  await update(User, user.id, { last_login: new Date().toISOString() });
  req.user = user;
  await audit(req, 'LOGIN', { entity: 'user', entityId: user.id, details: { via: 'otp' } });
  res.json({ token: signToken(user), user: { id: user.id, role: user.role, name: user.name, email: user.email } });
});

r.get('/me', authenticate, async (req, res) => {
  const u = req.user;
  const out = { id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone };
  if (u.hospital_id) out.hospital = await Hospital.findOne({ id: u.hospital_id }).select('id code name city state type').lean();
  if (u.patient) out.patient = u.patient;
  if (u.doctor) out.doctor = u.doctor;
  if (u.lab) out.lab = u.lab;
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
