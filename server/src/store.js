import { User, Hospital, Doctor, Patient, Encounter, Laboratory } from './db.js';

const ids = (rows, key) => [...new Set(rows.map((r) => r[key]).filter((v) => v != null))];

export const mapById = (rows) => new Map(rows.map((r) => [r.id, r]));

export async function loadUsers(list) {
  if (!list.length) return new Map();
  return mapById(await User.find({ id: { $in: list } }).select('id name email phone role status hospital_id created_at last_login').lean());
}

export async function loadHospitals(list) {
  if (!list.length) return new Map();
  return mapById(await Hospital.find({ id: { $in: list } }).lean());
}

export async function loadPatients(list) {
  if (!list.length) return new Map();
  const patients = await Patient.find({ id: { $in: list } }).lean();
  const users = await loadUsers(ids(patients, 'user_id'));
  return new Map(patients.map((p) => {
    const u = users.get(p.user_id) || {};
    return [p.id, { ...p, name: u.name ?? null, email: u.email ?? null, phone: u.phone ?? null }];
  }));
}

export async function loadDoctors(list) {
  if (!list.length) return new Map();
  const doctors = await Doctor.find({ id: { $in: list } }).lean();
  const users = await loadUsers(ids(doctors, 'user_id'));
  return new Map(doctors.map((d) => {
    const u = users.get(d.user_id) || {};
    return [d.id, { ...d, name: u.name ?? null, email: u.email ?? null, phone: u.phone ?? null, status: u.status ?? null }];
  }));
}

export async function loadLabs(list) {
  if (!list.length) return new Map();
  return mapById(await Laboratory.find({ id: { $in: list } }).lean());
}

export const lastVisitMap = async (patientIds, filter = {}) => {
  const rows = await Encounter.aggregate([
    { $match: { patient_id: { $in: patientIds }, ...filter } },
    { $group: { _id: '$patient_id', last: { $max: '$date' } } },
  ]);
  return new Map(rows.map((r) => [r._id, r.last]));
};

export async function encountersWithNames(list) {
  const docs = await loadDoctors(ids(list, 'doctor_id'));
  const hosp = await loadHospitals(ids(list, 'hospital_id'));
  return list.map((e) => {
    const d = docs.get(e.doctor_id);
    return {
      ...e,
      doctor_name: d?.name ?? null,
      specialization: d?.specialization ?? null,
      hospital_name: hosp.get(e.hospital_id)?.name ?? null,
      vitals: e.vitals || null,
    };
  });
}

export async function documentsWithNames(list) {
  const users = await loadUsers([...new Set([...ids(list, 'uploaded_by'), ...ids(list, 'verified_by')])]);
  const hosp = await loadHospitals(ids(list, 'hospital_id'));
  return list.map((d) => {
    const up = users.get(d.uploaded_by);
    return {
      id: d.id, category: d.category, title: d.title, doc_date: d.doc_date, filename: d.filename, mime: d.mime,
      size: d.size, sha256: d.sha256, verified: d.verified, created_at: d.created_at,
      uploaded_by_name: up?.name ?? null, uploaded_by_role: up?.role ?? null,
      hospital_name: hosp.get(d.hospital_id)?.name ?? null,
      verified_by_name: users.get(d.verified_by)?.name ?? null,
      verified_by_role: users.get(d.verified_by)?.role ?? null,
    };
  });
}
