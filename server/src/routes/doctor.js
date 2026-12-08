import { Router } from 'express';
import { Consent, Patient, Doctor, Hospital, Encounter, Appointment, Allergy, Condition } from '../db.js';
import { authenticate, requireRole } from '../auth.js';
import { loadUsers, lastVisitMap } from '../store.js';
import { ageOf } from '../ai.js';

const r = Router();
r.use(authenticate, requireRole('doctor'));

const monthKey = (d = new Date()) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

r.get('/patients', async (req, res) => {
  const d = req.user.doctor;
  const now = new Date().toISOString();
  const consents = await Consent.find({
    doctor_id: d.id, status: 'approved',
    $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }],
  }).sort({ id: -1 }).lean();
  const byPatient = new Map();
  for (const c of consents) if (!byPatient.has(c.patient_id)) byPatient.set(c.patient_id, c);
  const pids = [...byPatient.keys()];
  const patients = await Patient.find({ id: { $in: pids } }).lean();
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
  const rows = patients.map((p) => {
    const c = byPatient.get(p.id);
    return {
      id: p.id, health_id: p.health_id, dob: p.dob, gender: p.gender, blood_group: p.blood_group, city: p.city,
      name: users.get(p.user_id)?.name ?? null, phone: users.get(p.user_id)?.phone ?? null,
      consent_id: c.id, expires_at: c.expires_at, emergency: c.emergency, purpose: c.purpose,
      last_visit: lastVisits.get(p.id) ?? null,
      severe_allergies: severeMap.get(p.id) ?? 0,
      chronic: (chronicMap.get(p.id) || []).join(', ') || null,
    };
  });
  rows.sort((a, b) => String(b.last_visit || '').localeCompare(String(a.last_visit || '')));
  res.json(rows.map((p) => ({ ...p, age: ageOf(p.dob) })));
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

  const [hospital, activePatients, pendingRequests, encountersThisMonth, todayAppointments, emergencyAccesses] = await Promise.all([
    Hospital.findOne({ id: d.hospital_id }).select('name city').lean(),
    Consent.distinct('patient_id', { doctor_id: d.id, status: 'approved', $or: [{ expires_at: null }, { expires_at: '' }, { expires_at: { $gt: now } }] }),
    Consent.countDocuments({ doctor_id: d.id, status: 'pending' }),
    Encounter.countDocuments({ doctor_id: d.id, date: { $gte: monthStart } }),
    Appointment.countDocuments({ doctor_id: d.id, date: today, status: 'confirmed' }),
    Consent.countDocuments({ doctor_id: d.id, emergency: true }),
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
