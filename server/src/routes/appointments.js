import { Router } from 'express';
import { z } from 'zod';
import { Appointment, Hospital, Doctor, Patient, User, Consent, Assignment, insert, update } from '../db.js';
import { authenticate, activeConsent, HttpError } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../events.js';
import { setTreatingDoctor } from '../treatingDoctor.js';

const r = Router();
r.use(authenticate);

async function decorate(list) {
  const hospitals = await Hospital.find({ id: { $in: [...new Set(list.map((a) => a.hospital_id))] } }).lean();
  const doctors = await Doctor.find({ id: { $in: [...new Set(list.map((a) => a.doctor_id).filter(Boolean))] } }).lean();
  const docUsers = await User.find({ id: { $in: doctors.map((d) => d.user_id) } }).select('id name').lean();
  const patients = await Patient.find({ id: { $in: [...new Set(list.map((a) => a.patient_id))] } }).lean();
  const patUsers = await User.find({ id: { $in: patients.map((p) => p.user_id) } }).select('id name phone').lean();
  const hMap = new Map(hospitals.map((h) => [h.id, h]));
  const duMap = new Map(docUsers.map((u) => [u.id, u]));
  const dMap = new Map(doctors.map((d) => [d.id, d]));
  const pMap = new Map(patients.map((p) => [p.id, p]));
  const puMap = new Map(patUsers.map((u) => [u.id, u]));
  return list.map((a) => {
    const d = dMap.get(a.doctor_id);
    const p = pMap.get(a.patient_id);
    return {
      ...a,
      hospital_name: hMap.get(a.hospital_id)?.name ?? null,
      hospital_city: hMap.get(a.hospital_id)?.city ?? null,
      doctor_name: d ? duMap.get(d.user_id)?.name ?? null : null,
      specialization: d?.specialization ?? null,
      patient_name: p ? puMap.get(p.user_id)?.name ?? null : null,
      patient_phone: p ? puMap.get(p.user_id)?.phone ?? null : null,
      health_id: p?.health_id ?? null,
    };
  });
}

r.get('/', async (req, res) => {
  const u = req.user;
  if (u.role === 'patient') return res.json(await decorate(await Appointment.find({ patient_id: u.patient.id }).sort({ date: -1, time: -1 }).lean()));
  if (u.role === 'doctor') return res.json(await decorate(await Appointment.find({ doctor_id: u.doctor.id }).sort({ date: -1, time: 1 }).lean()));
  if (u.role === 'hospital_admin') {
    const rows = await Appointment.find({ hospital_id: u.hospital_id }).lean();
    rows.sort((a, b) => (a.status === 'requested' ? 0 : 1) - (b.status === 'requested' ? 0 : 1) || String(b.date).localeCompare(String(a.date)));
    return res.json(await decorate(rows));
  }
  throw new HttpError(403, 'Not available');
});

r.post('/', async (req, res) => {
  if (req.user.role !== 'patient') throw new HttpError(403, 'Only patients can book appointments here');
  const data = z.object({
    hospital_id: z.coerce.number().int(),
    doctor_id: z.coerce.number().int().optional().nullable(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => d >= new Date().toISOString().slice(0, 10), 'Date must be today or later'),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    department: z.string().trim().max(80).optional(),
    reason: z.string().trim().min(3).max(500),
  }).parse(req.body);
  if (!(await Hospital.findOne({ id: data.hospital_id, status: 'approved' }))) throw new HttpError(400, 'Invalid hospital');
  if (data.doctor_id) {
    const doc = await Doctor.findOne({ id: data.doctor_id, hospital_id: data.hospital_id }).lean();
    if (!doc) throw new HttpError(400, 'Doctor does not belong to this hospital');
    if (!(await User.findOne({ id: doc.user_id, role: 'doctor', status: 'active' }).select('id').lean())) throw new HttpError(400, 'Selected doctor is not available');
  }
  const id = await insert(Appointment, { ...data, patient_id: req.user.patient.id });
  await audit(req, 'APPOINTMENT_REQUESTED', { entity: 'appointment', entityId: id, patientId: req.user.patient.id, hospitalId: data.hospital_id });
  const admins = await User.find({ role: 'hospital_admin', hospital_id: data.hospital_id, status: 'active' }).select('id').lean();
  for (const a of admins)
    await notify(a.id, { type: 'info', title: 'New appointment request', body: `${req.user.name} · ${data.date} ${data.time} · ${data.reason}`, link: '/hospital/appointments' });
  res.status(201).json({ id });
});

r.patch('/:id', async (req, res) => {
  const u = req.user;
  const raw = await Appointment.findOne({ id: Number(req.params.id) }).lean();
  if (!raw) throw new HttpError(404, 'Appointment not found');
  const [a] = await decorate([raw]);
  const data = z.object({
    status: z.enum(['requested', 'confirmed', 'completed', 'cancelled', 'rejected', 'no_show']).optional(),
    doctor_id: z.coerce.number().int().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  }).parse(req.body);

  if (u.role === 'patient') {
    if (a.patient_id !== u.patient.id || data.status !== 'cancelled' || Object.keys(data).length !== 1) throw new HttpError(403, 'You can only cancel your appointment');
    if (!['requested', 'confirmed'].includes(a.status)) throw new HttpError(409, `This appointment is already ${a.status}`);
  } else if (u.role === 'hospital_admin') {
    if (a.hospital_id !== u.hospital_id) throw new HttpError(403, 'Not your hospital');
    if (data.status === 'confirmed' && !['requested', 'confirmed'].includes(a.status)) throw new HttpError(409, `This appointment is already ${a.status}`);
    if (['rejected', 'cancelled'].includes(data.status) && !['requested', 'confirmed'].includes(a.status)) throw new HttpError(409, `This appointment is already ${a.status}`);
  } else if (u.role === 'doctor') {
    if (a.doctor_id !== u.doctor.id || data.doctor_id) throw new HttpError(403, 'Not your appointment');
  } else throw new HttpError(403, 'Not allowed');

  const doctorId = data.doctor_id ?? a.doctor_id;
  if (data.doctor_id || (data.status === 'confirmed' && doctorId)) {
    const doc = await Doctor.findOne({ id: doctorId, hospital_id: a.hospital_id }).lean();
    if (!doc) throw new HttpError(400, 'Doctor not in this hospital');
    if (!(await User.findOne({ id: doc.user_id, role: 'doctor', status: 'active' }).select('id').lean())) throw new HttpError(400, 'Selected doctor is not available at this hospital');
  }
  if (data.status === 'confirmed' && !doctorId) throw new HttpError(400, 'Assign a doctor before confirming');
  const patch = { ...data };
  if (data.status === 'completed') {
    patch.completed_at = new Date().toISOString();
    patch.completed_by = u.id;
  }
  await update(Appointment, a.id, patch);

  let reassigned = null;
  if (data.status === 'confirmed' && doctorId) {
    reassigned = await setTreatingDoctor({
      patientId: a.patient_id, doctorId, hospitalId: a.hospital_id, assignedBy: u.id, source: 'appointment',
    });
  }
  if (data.status === 'completed' && doctorId) {
    const closed = await Assignment.updateMany(
      { patient_id: a.patient_id, doctor_id: doctorId, hospital_id: a.hospital_id, status: 'active' },
      { $set: { status: 'completed', completed_at: patch.completed_at, completed_by: u.id, updated_at: patch.completed_at } },
    );
    if (closed.modifiedCount) {
      await audit(req, 'PATIENT_VISIT_COMPLETED', {
        entity: 'assignment', entityId: a.patient_id, patientId: a.patient_id, hospitalId: a.hospital_id,
        details: { doctor_id: doctorId, appointment_id: a.id, auto: true },
      });
    }
  }
  if (['cancelled', 'rejected', 'no_show'].includes(data.status) && doctorId) {
    const nowIso = new Date().toISOString();
    const anotherOpen = await Appointment.exists({
      patient_id: a.patient_id, doctor_id: doctorId, hospital_id: a.hospital_id,
      status: { $in: ['requested', 'confirmed'] }, id: { $ne: a.id },
    });
    if (!anotherOpen) {
      const removed = await Assignment.updateMany(
        { patient_id: a.patient_id, doctor_id: doctorId, hospital_id: a.hospital_id, status: 'active', source: 'appointment' },
        { $set: { status: 'removed', updated_at: nowIso } },
      );
      if (removed.modifiedCount) {
        await audit(req, 'PATIENT_ASSIGNMENT_REMOVED', {
          entity: 'appointment', entityId: a.id, patientId: a.patient_id, hospitalId: a.hospital_id,
          details: { doctor_id: doctorId, reason: `appointment_${data.status}` },
        });
      }
    }
  }
  const auditDetails = { ...patch };
  if (reassigned?.previousDoctorIds.length) {
    auditDetails.reassigned_from = reassigned.previousDoctorIds;
    auditDetails.moved_appointments = reassigned.movedAppointments.length;
  }
  await audit(req, 'APPOINTMENT_UPDATED', { entity: 'appointment', entityId: a.id, patientId: a.patient_id, hospitalId: a.hospital_id, details: auditDetails });

  const patient = await Patient.findOne({ id: a.patient_id }).select('user_id').lean();
  const nextDate = data.date || a.date;
  const nextTime = data.time || a.time;
  if (u.role !== 'patient' && Object.keys(data).length) {
    const bad = ['cancelled', 'rejected', 'no_show'].includes(data.status);
    const good = ['confirmed', 'completed'].includes(data.status);
    const title = data.status === 'rejected' ? 'Appointment rejected' : data.status ? `Appointment ${data.status}` : 'Appointment updated';
    await notify(patient?.user_id, {
      type: bad ? 'warning' : good ? 'success' : 'info',
      title,
      body: `${a.hospital_name} · ${nextDate} ${nextTime}${data.status === 'rejected' ? ' — please book another slot or contact the hospital' : ''}`,
      link: '/patient/appointments',
    });
  }

  if (data.status === 'confirmed' && doctorId) {
    const doc = await Doctor.findOne({ id: doctorId }).select('user_id hospital_id').lean();
    const assignedName = (await User.findOne({ id: doc?.user_id }).select('name').lean())?.name ?? 'the new doctor';
    if (reassigned?.previousDoctorIds.length) {
      const prevDocs = await Doctor.find({ id: { $in: reassigned.previousDoctorIds } }).select('user_id').lean();
      for (const pd of prevDocs) {
        await notify(pd.user_id, {
          type: 'warning', title: 'Patient reassigned',
          body: `${a.patient_name} (${a.health_id}) is now assigned to Dr. ${assignedName}.${reassigned.movedAppointments.length ? ' Their open appointment was moved to the new doctor.' : ''}`,
          link: '/doctor/appointments',
        });
      }
    }
    await notify(doc?.user_id, { type: 'info', title: 'Appointment assigned', body: `${a.patient_name} (${a.health_id}) · ${nextDate} ${nextTime}`, link: '/doctor/appointments' });
    // Confirmed appointment auto-raises a consent request so the doctor can prepare; the patient still decides.
    if (!(await activeConsent(a.patient_id, doctorId)) && !(await Consent.findOne({ patient_id: a.patient_id, doctor_id: doctorId, status: 'pending' }))) {
      const cid = await insert(Consent, { patient_id: a.patient_id, doctor_id: doctorId, hospital_id: doc?.hospital_id, purpose: `Appointment on ${nextDate}: ${a.reason}`, requested_days: 30 });
      await notify(patient?.user_id, { type: 'consent', title: 'Access request for your appointment', body: 'Allow your doctor to view your records before the visit?', link: '/patient/consents' });
      await audit(req, 'CONSENT_REQUESTED', { entity: 'consent', entityId: cid, patientId: a.patient_id, details: { via: 'appointment' } });
    }
  }
  if (u.role === 'patient') {
    const admins = await User.find({ role: 'hospital_admin', hospital_id: a.hospital_id }).select('id').lean();
    for (const ad of admins)
      await notify(ad.id, { type: 'warning', title: 'Appointment cancelled by patient', body: `${a.patient_name} · ${a.date} ${a.time}`, link: '/hospital/appointments' });
  }
  res.json({ ok: true });
});

export default r;
