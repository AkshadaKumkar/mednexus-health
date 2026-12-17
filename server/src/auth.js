import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User, Patient, Doctor, Laboratory, Consent, Encounter, Appointment, HospitalPatient } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiry });
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Session expired, please sign in again');
  }
  const user = await User.findOne({ id: Number(payload.sub) }).select('-password_hash').lean();
  if (!user) throw new HttpError(401, 'Account not found');
  if (user.status !== 'active') throw new HttpError(403, `Account is ${user.status}`);
  delete user._id;
  if (user.role === 'patient') user.patient = await Patient.findOne({ user_id: user.id }).lean();
  if (user.role === 'doctor') user.doctor = await Doctor.findOne({ user_id: user.id }).lean();
  if (user.role === 'lab') user.lab = await Laboratory.findOne({ id: Number(user.lab_id) }).lean();
  if (user.patient) delete user.patient._id;
  if (user.doctor) delete user.doctor._id;
  if (user.lab) delete user.lab._id;
  req.user = user;
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw new HttpError(403, 'You do not have permission for this action');
  next();
};

export async function activeConsent(patientId, doctorId) {
  const now = new Date().toISOString();
  const c = await Consent.findOne({
    patient_id: Number(patientId),
    doctor_id: Number(doctorId),
    status: 'approved',
    $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }],
  }).sort({ emergency: 1, id: -1 }).lean();
  if (c) delete c._id;
  return c || undefined;
}

export async function hospitalHasPatient(hospitalId, patientId) {
  const pid = Number(patientId);
  if (!hospitalId || !pid) return false;
  if (await Patient.exists({ id: pid, registered_by_hospital: hospitalId })) return true;
  if (await HospitalPatient.exists({ hospital_id: Number(hospitalId), patient_id: pid, hidden: { $ne: true } })) return true;
  if (await Encounter.exists({ hospital_id: Number(hospitalId), patient_id: pid })) return true;
  return !!(await Appointment.exists({ hospital_id: Number(hospitalId), patient_id: pid }));
}

// Clinical data is gated by explicit patient consent (or a logged break-glass grant).
// Hospital admins get read-only access to records of patients scanned/registered/served at their own hospital.
export async function assertClinicalAccess(req, patientId) {
  const u = req.user;
  if (u.role === 'patient') {
    if (u.patient?.id !== Number(patientId)) throw new HttpError(403, 'Access denied');
    return { mode: 'self' };
  }
  if (u.role === 'doctor') {
    const c = await activeConsent(patientId, u.doctor.id);
    if (!c) throw new HttpError(403, 'No active consent from this patient. Request access or use emergency access.');
    return { mode: c.emergency ? 'emergency' : 'consent', consent: c };
  }
  if (u.role === 'hospital_admin') {
    if (!(await hospitalHasPatient(u.hospital_id, patientId))) throw new HttpError(403, 'This patient is not registered or scanned at your hospital');
    return { mode: 'hospital' };
  }
  throw new HttpError(403, 'Administrators cannot view clinical records');
}

export async function getPatientOr404(patientId) {
  const p = await Patient.findOne({ id: Number(patientId) }).lean();
  if (!p) throw new HttpError(404, 'Patient not found');
  const u = await User.findOne({ id: p.user_id }).select('name email phone').lean();
  const out = { ...p, name: u?.name ?? null, email: u?.email ?? null, phone: u?.phone ?? null };
  delete out._id;
  return out;
}
