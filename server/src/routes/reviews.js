import { Router } from 'express';
import { z } from 'zod';
import { Appointment, Doctor, Hospital, Patient, Review, User, insert } from '../db.js';
import { authenticate, requireRole, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';

const r = Router();
r.use(authenticate);

const maskName = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Patient';
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
};

async function decorateReviews(rows) {
  const [patients, doctors, hosts] = await Promise.all([
    Patient.find({ id: { $in: [...new Set(rows.map((x) => x.patient_id))] } }).select('id user_id').lean(),
    Doctor.find({ id: { $in: [...new Set(rows.map((x) => x.doctor_id))] } }).select('id user_id specialization hospital_id').lean(),
    Hospital.find({ id: { $in: [...new Set(rows.map((x) => x.hospital_id).filter(Boolean))] } }).select('id name city').lean(),
  ]);
  const users = await User.find({ id: { $in: [...new Set([...patients.map((p) => p.user_id), ...doctors.map((d) => d.user_id)])] } }).select('id name').lean();
  const uMap = new Map(users.map((u) => [u.id, u.name]));
  const pMap = new Map(patients.map((p) => [p.id, p]));
  const dMap = new Map(doctors.map((d) => [d.id, d]));
  const hMap = new Map(hosts.map((h) => [h.id, h]));
  return rows.map((x) => {
    const p = pMap.get(x.patient_id);
    const d = dMap.get(x.doctor_id);
    const h = hMap.get(x.hospital_id);
    return {
      ...x,
      patient_name: p ? maskName(uMap.get(p.user_id)) : 'Patient',
      doctor_name: d ? uMap.get(d.user_id) ?? null : null,
      specialization: d?.specialization ?? null,
      hospital_name: h?.name ?? null,
    };
  });
}

async function summaryFor(doctorId) {
  const rows = await Review.find({ doctor_id: doctorId, verified: true }).select('rating').lean();
  if (!rows.length) return { rating: null, review_count: 0 };
  return { rating: +(rows.reduce((a, x) => a + x.rating, 0) / rows.length).toFixed(1), review_count: rows.length };
}

// Same rule as the public doctor card: only patients with a completed visit can rate a doctor.
r.get('/eligible', requireRole('patient'), async (req, res) => {
  const pid = req.user.patient.id;
  const appointments = await Appointment.find({ patient_id: pid, doctor_id: { $ne: null }, status: 'completed' }).sort({ date: -1 }).lean();
  const doctors = await Doctor.find({ id: { $in: [...new Set(appointments.map((a) => a.doctor_id))] } }).lean();
  const [users, hospitals, reviews] = await Promise.all([
    User.find({ id: { $in: doctors.map((d) => d.user_id) } }).select('id name').lean(),
    Hospital.find({ id: { $in: [...new Set(appointments.map((a) => a.hospital_id))] } }).select('id name city').lean(),
    Review.find({ patient_id: pid }).lean(),
  ]);
  const uMap = new Map(users.map((u) => [u.id, u.name]));
  const dMap = new Map(doctors.map((d) => [d.id, d]));
  const hMap = new Map(hospitals.map((h) => [h.id, h]));
  const byAppointment = new Map(reviews.filter((x) => x.appointment_id).map((x) => [x.appointment_id, x]));
  res.json(
    appointments
      .filter((a) => dMap.has(a.doctor_id))
      .map((a) => {
        const d = dMap.get(a.doctor_id);
        const review = byAppointment.get(a.id) || null;
        return {
          appointment_id: a.id,
          date: a.date,
          hospital_name: hMap.get(a.hospital_id)?.name ?? null,
          doctor_id: a.doctor_id,
          doctor_name: uMap.get(d.user_id) ?? null,
          specialization: d.specialization,
          rating: review?.rating ?? null,
          comment: review?.comment ?? null,
          review_id: review?.id ?? null,
        };
      })
  );
});

r.get('/mine', requireRole('patient'), async (req, res) => {
  res.json(await decorateReviews(await Review.find({ patient_id: req.user.patient.id }).sort({ id: -1 }).lean()));
});

r.post('/', requireRole('patient'), async (req, res) => {
  const data = z
    .object({
      doctor_id: z.coerce.number().int().positive(),
      appointment_id: z.coerce.number().int().positive().optional(),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().max(600).optional().nullable(),
    })
    .parse(req.body);

  const pid = req.user.patient.id;
  if (!(await Doctor.findOne({ id: data.doctor_id }))) throw new HttpError(404, 'Doctor not found');

  let appointment;
  if (data.appointment_id) {
    appointment = await Appointment.findOne({ id: data.appointment_id, patient_id: pid }).lean();
    if (!appointment || appointment.doctor_id !== data.doctor_id) throw new HttpError(403, 'This appointment is not yours or does not match the doctor');
  } else {
    const reviewed = new Set((await Review.find({ patient_id: pid, doctor_id: data.doctor_id }).select('appointment_id').lean()).map((x) => x.appointment_id).filter(Boolean));
    appointment = (await Appointment.find({ patient_id: pid, doctor_id: data.doctor_id, status: 'completed' }).sort({ date: -1 }).lean()).find((a) => !reviewed.has(a.id));
  }
  if (!appointment) throw new HttpError(403, 'You can review a doctor after a completed visit with them');
  if (appointment.status !== 'completed') throw new HttpError(403, 'Reviews open after the visit is marked completed');
  if (await Review.findOne({ appointment_id: appointment.id })) throw new HttpError(409, 'You have already reviewed this visit');

  const id = await insert(Review, {
    patient_id: pid,
    doctor_id: data.doctor_id,
    hospital_id: appointment.hospital_id,
    appointment_id: appointment.id,
    rating: data.rating,
    comment: data.comment || null,
    verified: true,
  });
  await audit(req, 'DOCTOR_REVIEWED', { entity: 'review', entityId: id, patientId: pid, hospitalId: appointment.hospital_id, details: { doctor_id: data.doctor_id, rating: data.rating } });

  const doc = await Doctor.findOne({ id: data.doctor_id }).select('user_id').lean();
  if (doc) {
    await notify(doc.user_id, {
      type: 'success',
      title: 'New patient review',
      body: `A verified patient rated your visit ${data.rating}/5${data.comment ? `: "${data.comment.slice(0, 80)}"` : ''}.`,
      link: '/doctor',
    });
  }
  res.status(201).json({ id, rating: data.rating, verified: true });
});

r.get('/doctor/:id', async (req, res) => {
  const doctor = await Doctor.findOne({ id: Number(req.params.id) }).lean();
  if (!doctor) throw new HttpError(404, 'Doctor not found');
  const [user, hospital, reviews, summary] = await Promise.all([
    User.findOne({ id: doctor.user_id }).select('name').lean(),
    Hospital.findOne({ id: doctor.hospital_id }).select('name city').lean(),
    Review.find({ doctor_id: doctor.id, verified: true }).sort({ id: -1 }).limit(100).lean(),
    summaryFor(doctor.id),
  ]);
  res.json({
    doctor: {
      id: doctor.id,
      name: user?.name ?? null,
      specialization: doctor.specialization,
      qualification: doctor.qualification,
      experience_years: doctor.experience_years,
      hospital_name: hospital?.name ?? null,
      hospital_city: hospital?.city ?? null,
    },
    summary,
    reviews: await decorateReviews(reviews),
  });
});

export default r;
