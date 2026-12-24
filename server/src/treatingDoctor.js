import { Assignment, Appointment, Consent, insert, update } from './db.js';

// One treating doctor per patient per hospital: selecting a new doctor closes the previous
// active assignment as reassigned (not completed) and moves the patient's open appointments.
export async function setTreatingDoctor({ patientId, doctorId, hospitalId, assignedBy, source = 'front_desk' }) {
  const nowIso = new Date().toISOString();
  const active = await Assignment.find({ patient_id: patientId, hospital_id: hospitalId, status: 'active' }).sort({ id: -1 }).lean();
  const keep = active.find((a) => a.doctor_id === doctorId) || null;
  const replacedAssignments = active.filter((a) => a.id !== keep?.id && a.doctor_id !== doctorId);
  const duplicateAssignments = active.filter((a) => a.id !== keep?.id && a.doctor_id === doctorId);

  for (const a of replacedAssignments) {
    await update(Assignment, a.id, {
      status: 'reassigned', reassigned_to: doctorId, reassigned_at: nowIso, reassigned_by: assignedBy, updated_at: nowIso,
    });
  }
  for (const a of duplicateAssignments) {
    await update(Assignment, a.id, { status: 'superseded', updated_at: nowIso });
  }
  if (keep) await update(Assignment, keep.id, { updated_at: nowIso });
  else await insert(Assignment, {
    patient_id: patientId, doctor_id: doctorId, hospital_id: hospitalId,
    assigned_by: assignedBy, status: 'active', source,
  });

  const openAppointments = await Appointment.find({
    patient_id: patientId,
    hospital_id: hospitalId,
    status: { $in: ['requested', 'confirmed'] },
    doctor_id: { $ne: doctorId },
  }).select('id doctor_id status date time').lean();
  const movedAppointmentIds = openAppointments.map((a) => a.id);
  if (movedAppointmentIds.length) {
    await Appointment.updateMany({ id: { $in: movedAppointmentIds } }, { $set: { doctor_id: doctorId, updated_at: nowIso } });
  }

  const previousDoctorIds = [...new Set([
    ...replacedAssignments.map((a) => a.doctor_id),
    ...openAppointments.map((a) => a.doctor_id),
  ].filter((id) => id && id !== doctorId))];

  let supersededConsents = 0;
  if (previousDoctorIds.length) {
    const res = await Consent.updateMany(
      { patient_id: patientId, doctor_id: { $in: previousDoctorIds }, status: 'pending', emergency: false },
      { $set: { status: 'superseded', decided_at: nowIso } },
    );
    supersededConsents = res.modifiedCount ?? 0;
  }

  return {
    already: !!keep && !replacedAssignments.length && !duplicateAssignments.length,
    previousDoctorIds,
    movedAppointments: openAppointments,
    supersededConsents,
  };
}
