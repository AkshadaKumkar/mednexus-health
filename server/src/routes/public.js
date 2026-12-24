import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { Hospital, User, Doctor, Patient, Encounter, Lab, Document, Allergy, Condition, Medication } from '../db.js';
import { HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { ageOf, llmEnabled } from '../ai.js';
import { ratingsFor } from '../recommend.js';

const r = Router();

r.get('/hospitals', async (_req, res) => {
  const hospitals = await Hospital.find({ status: 'approved' }).sort({ name: 1 }).lean();
  const counts = await User.aggregate([
    { $match: { role: 'doctor', status: 'active' } },
    { $group: { _id: '$hospital_id', n: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [c._id, c.n]));
  res.json(hospitals.map((h) => ({
    id: h.id, code: h.code, name: h.name, type: h.type, city: h.city, state: h.state,
    address: h.address, phone: h.phone, beds: h.beds, doctors: map.get(h.id) ?? 0,
  })));
});

r.get('/hospitals/:id/doctors', async (req, res) => {
  const doctors = await Doctor.find({ hospital_id: Number(req.params.id) }).lean();
  const users = await User.find({ id: { $in: doctors.map((d) => d.user_id) }, status: 'active' }).select('id name').lean();
  const map = new Map(users.map((u) => [u.id, u.name]));
  const ratings = await ratingsFor(doctors.map((d) => d.id));
  res.json(
    doctors
      .filter((d) => map.has(d.user_id))
      .map((d) => {
        const r = ratings.get(d.id) || { rating: null, review_count: 0 };
        return { id: d.id, name: map.get(d.user_id), specialization: d.specialization, qualification: d.qualification, experience_years: d.experience_years, rating: r.rating, review_count: r.review_count };
      })
      .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || String(a.name).localeCompare(String(b.name)))
  );
});

r.get('/stats', async (_req, res) => {
  const [hospitals, doctors, patients, records] = await Promise.all([
    Hospital.countDocuments({ status: 'approved' }),
    User.countDocuments({ role: 'doctor', status: 'active' }),
    Patient.countDocuments(),
    Promise.all([Encounter.countDocuments(), Lab.countDocuments(), Document.countDocuments({ patient_id: { $ne: null } })]).then((x) => x.reduce((a, b) => a + b, 0)),
  ]);
  res.json({ hospitals, doctors, patients, records, ai: llmEnabled() ? 'llm' : 'local' });
});

// Opt-in emergency card: lets first responders see life-saving info from the QR without login. Every view is audited.
const emergencyLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20 });
r.get('/emergency/:token', emergencyLimiter, async (req, res) => {
  const p = await Patient.findOne({ qr_token: req.params.token }).lean();
  if (!p) throw new HttpError(404, 'Invalid or revoked health card');
  const u = await User.findOne({ id: p.user_id }).select('name').lean();
  const base = { name: u?.name ?? null, health_id: p.health_id, emergencyPublic: !!p.emergency_public };
  if (!p.emergency_public) return res.json(base);
  await audit(req, 'EMERGENCY_CARD_VIEWED', { entity: 'patient', entityId: p.id, patientId: p.id, emergency: true });
  const [allergies, conditions, medications] = await Promise.all([
    Allergy.find({ patient_id: p.id }).select('substance reaction severity').lean(),
    Condition.find({ patient_id: p.id, status: 'active', chronic: true }).select('name').lean(),
    Medication.find({ patient_id: p.id, status: 'active' }).select('name dosage').lean(),
  ]);
  res.json({
    ...base,
    photo: p.photo ?? null,
    age: ageOf(p.dob),
    gender: p.gender,
    blood_group: p.blood_group,
    organ_donor: !!p.organ_donor,
    emergency_contact: p.emergency_name ? { name: p.emergency_name, phone: p.emergency_phone, relation: p.emergency_relation } : null,
    allergies: allergies.map((a) => ({ substance: a.substance, reaction: a.reaction, severity: a.severity })),
    conditions: conditions.map((c) => c.name),
    medications: medications.map((m) => ({ name: m.name, dosage: m.dosage })),
  });
});

export default r;
