import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const now = () => new Date().toISOString();

function schema(def, { hide = [], ...extra } = {}) {
  const s = new mongoose.Schema(
    { id: { type: Number, unique: true }, ...def },
    { versionKey: false, id: false, minimize: false, ...extra }
  );
  const strip = (_doc, ret) => {
    delete ret._id;
    for (const k of hide) delete ret[k];
    return ret;
  };
  s.set('toJSON', { transform: strip });
  s.set('toObject', { transform: strip });
  return s;
}

export const Hospital = mongoose.model('Hospital', schema({
  code: { type: String, index: true },
  name: String,
  reg_no: String,
  type: { type: String, default: 'Multi-speciality' },
  address: String, city: String, state: String, phone: String, email: String,
  beds: { type: Number, default: 0 },
  status: { type: String, default: 'pending' },
  created_at: { type: String, default: now },
}));

export const User = mongoose.model('User', schema({
  role: { type: String, enum: ['patient', 'doctor', 'hospital_admin', 'super_admin'], index: true },
  email: { type: String, unique: true, lowercase: true, trim: true },
  password_hash: String,
  name: String,
  phone: String,
  status: { type: String, default: 'active' },
  hospital_id: Number,
  last_login: String,
  created_at: { type: String, default: now },
}, { hide: ['password_hash'] }));

export const Patient = mongoose.model('Patient', schema({
  user_id: { type: Number, unique: true },
  health_id: { type: String, unique: true },
  qr_token: { type: String, unique: true },
  photo: String,
  dob: String, gender: String, blood_group: String,
  address: String, city: String, state: String,
  height_cm: Number, weight_kg: Number,
  emergency_name: String, emergency_phone: String, emergency_relation: String,
  organ_donor: { type: Boolean, default: false },
  emergency_public: { type: Boolean, default: true },
  registered_by_hospital: Number,
  share_code: String, share_code_expires: String,
  created_at: { type: String, default: now },
}));

export const Doctor = mongoose.model('Doctor', schema({
  user_id: { type: Number, unique: true },
  hospital_id: { type: Number, index: true },
  specialization: String,
  license_no: { type: String, unique: true },
  qualification: String,
  experience_years: { type: Number, default: 0 },
}));

export const Consent = mongoose.model('Consent', schema({
  patient_id: { type: Number, index: true },
  doctor_id: { type: Number, index: true },
  hospital_id: Number,
  status: { type: String, default: 'pending' },
  scope: { type: String, default: 'full' },
  purpose: String,
  emergency: { type: Boolean, default: false },
  reason: String,
  requested_days: Number,
  requested_at: { type: String, default: now },
  decided_at: String,
  expires_at: String,
}));

export const Encounter = mongoose.model('Encounter', schema({
  patient_id: { type: Number, index: true },
  doctor_id: { type: Number, index: true },
  hospital_id: { type: Number, index: true },
  type: { type: String, default: 'OPD' },
  date: String,
  chief_complaint: String, symptoms: String, diagnosis: String, notes: String,
  vitals: { type: mongoose.Schema.Types.Mixed, default: null },
  follow_up_date: String,
  hash: String,
  created_at: { type: String, default: now },
}));

const recordFields = {
  patient_id: { type: Number, index: true },
  added_by: Number,
  hospital_id: Number,
  verified: { type: Boolean, default: true },
  created_at: { type: String, default: now },
};

export const Condition = mongoose.model('Condition', schema({
  ...recordFields,
  name: String, icd_code: String,
  status: { type: String, default: 'active' },
  chronic: { type: Boolean, default: false },
  onset_date: String, notes: String,
}));

export const Allergy = mongoose.model('Allergy', schema({
  ...recordFields,
  substance: String, reaction: String,
  severity: { type: String, default: 'moderate' },
}));

export const Medication = mongoose.model('Medication', schema({
  ...recordFields,
  encounter_id: Number,
  name: String, dosage: String, frequency: String, duration: String,
  route: { type: String, default: 'Oral' },
  instructions: String,
  status: { type: String, default: 'active' },
  start_date: String, end_date: String,
}));

export const Immunization = mongoose.model('Immunization', schema({
  ...recordFields,
  vaccine: String, date: String, dose: String, notes: String,
}));

export const Procedure = mongoose.model('Procedure', schema({
  ...recordFields,
  name: String, date: String, notes: String,
}));

export const Lab = mongoose.model('Lab', schema({
  ...recordFields,
  encounter_id: Number,
  test_name: String, value: Number, value_text: String, unit: String,
  ref_low: Number, ref_high: Number,
  flag: { type: String, default: 'normal' },
  date: String,
}));

export const Document = mongoose.model('Document', schema({
  patient_id: { type: Number, index: true },
  uploaded_by: Number,
  hospital_id: Number,
  category: { type: String, default: 'other' },
  title: String, doc_date: String,
  filename: String, mime: String, size: Number,
  storage_name: String, iv: String, tag: String, sha256: String,
  verified: { type: Boolean, default: false },
  verified_by: Number,
  created_at: { type: String, default: now },
}));

export const Appointment = mongoose.model('Appointment', schema({
  patient_id: { type: Number, index: true },
  hospital_id: { type: Number, index: true },
  doctor_id: { type: Number, index: true },
  date: String, time: String,
  department: String, reason: String,
  status: { type: String, default: 'requested' },
  created_at: { type: String, default: now },
}));

export const Review = mongoose.model('Review', schema({
  patient_id: { type: Number, index: true },
  doctor_id: { type: Number, index: true },
  hospital_id: Number,
  appointment_id: { type: Number, unique: true, sparse: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: String,
  verified: { type: Boolean, default: true },
  created_at: { type: String, default: now },
}));

export const Notification = mongoose.model('Notification', schema({
  user_id: { type: Number, index: true },
  type: { type: String, default: 'info' },
  title: String, body: String, link: String,
  read: { type: Boolean, default: false },
  created_at: { type: String, default: now },
}));

export const AuditLog = mongoose.model('AuditLog', schema({
  ts: { type: String, required: true },
  actor_id: Number, actor_role: String, actor_name: String,
  action: { type: String, required: true },
  entity: String, entity_id: Number,
  patient_id: { type: Number, index: true },
  hospital_id: { type: Number, index: true },
  ip: String, details: String,
  emergency: { type: Boolean, default: false },
  prev_hash: { type: String, required: true },
  hash: { type: String, required: true },
}));

const Counter = mongoose.model('Counter', new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false }));

export async function nextId(name) {
  const c = await Counter.findByIdAndUpdate(name, { $inc: { seq: 1 } }, { returnDocument: 'after', upsert: true }).lean();
  return c.seq;
}

export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  return mongoose.connection;
}

export const dbReady = () => mongoose.connection.readyState === 1;
export const dbName = () => mongoose.connection.name;

export async function insert(Model, obj) {
  const id = await nextId(Model.modelName.toLowerCase());
  const data = Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
  await Model.create({ ...data, id });
  return id;
}

export async function update(Model, id, obj) {
  const data = Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
  if (!Object.keys(data).length) return;
  await Model.updateOne({ id: Number(id) }, { $set: data });
}

export async function dropAll() {
  const names = mongoose.modelNames().filter((n) => n !== 'Counter');
  await Promise.all(names.map((n) => mongoose.model(n).deleteMany({})));
  await Counter.deleteMany({});
}
