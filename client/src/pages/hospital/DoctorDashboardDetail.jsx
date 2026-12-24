import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Activity, ArrowLeft, Users, Hourglass, BadgeCheck, Stethoscope, Mail, Phone, Eye, ScanLine, FilePlus2 } from 'lucide-react';
import { useFetch, fmtDate, timeAgo } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Table, Badge, Avatar, Alert, StatusBadge } from '../../components/ui';
import { EncounterModal } from '../doctor/PatientView';

const DUTY_LABEL = { available: 'Available', on_duty: 'On duty', off_duty: 'Off duty' };

function PatientCell({ p }) {
  return (
    <div className="flex items-center gap-3">
      {p.photo ? <img src={p.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : <Avatar name={p.name} className="h-9 w-9 text-xs" />}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="font-semibold text-slate-900">{p.name}</p>
          {p.incomplete && <Badge tone="amber">Incomplete</Badge>}
        </div>
        <p className="font-mono text-xs text-blue-700">{p.health_id || '—'}</p>
        <p className="text-xs text-slate-500">
          {p.age != null ? `${p.age} yrs` : 'Age —'} · {p.gender || '—'}{p.phone ? ` · ${p.phone}` : ''}
        </p>
      </div>
    </div>
  );
}

export default function HospitalDoctorDashboardDetail() {
  const { doctorId } = useParams();
  const { data, error, loading, reload } = useFetch(`/hospital/doctors/${doctorId}/dashboard`);
  const [visit, setVisit] = useState(null);

  if (loading && !data) return <PageLoader />;

  const back = (
    <Link to="/hospital/doctor-dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800">
      <ArrowLeft className="h-4 w-4" /> All doctors
    </Link>
  );

  if (error && !data) {
    return (
      <div className="space-y-4">
        {back}
        <Alert tone="red" title="Could not load doctor dashboard">{error.message}</Alert>
      </div>
    );
  }

  const { doctor, stats, pendingPatients, completedPatients } = data;

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={`Dr. ${doctor.name}`}
        subtitle={`${doctor.specialization} · ${doctor.qualification} · ${doctor.experience_years} yrs experience`}
        icon={Activity}
        actions={<Link to="/hospital/scan" className="btn-secondary"><ScanLine className="h-4 w-4" /> Scan &amp; Assign</Link>}
      />

      <div className="card flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={doctor.name} className="h-14 w-14 text-lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900">Dr. {doctor.name}</h2>
              <StatusBadge status={doctor.status} />
              <Badge tone="blue">{DUTY_LABEL[doctor.duty_status] || DUTY_LABEL.available}</Badge>
            </div>
            <p className="mt-0.5 text-sm text-slate-600">{doctor.specialization} · {doctor.license_no}</p>
            <p className="text-xs text-slate-500">{doctor.hospital?.name}{doctor.hospital?.city ? `, ${doctor.hospital.city}` : ''}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-blue-600" /> {doctor.email}</span>
          {doctor.phone && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-blue-600" /> {doctor.phone}</span>}
          <span className="flex items-center gap-1.5"><Stethoscope className="h-3.5 w-3.5 text-blue-600" /> {doctor.last_login ? `Active ${timeAgo(doctor.last_login)}` : 'Not signed in yet'}</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total Patients" value={stats.totalPatients} icon={Users} tone="sky" />
        <Stat label="Pending Patients" value={stats.pendingPatients} icon={Hourglass} tone="amber" />
        <Stat label="Completed Patients" value={stats.completedPatients} icon={BadgeCheck} tone="teal" />
      </div>

      <div className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-slate-900"><Hourglass className="h-4 w-4 text-amber-600" /> Pending Patients</h3>
            <p className="mt-0.5 text-xs text-slate-500">Assigned to Dr. {doctor.name} or booked with an appointment — awaiting a recorded visit</p>
          </div>
          <Badge tone="amber">{pendingPatients.length}</Badge>
        </div>
        <Table
          rows={pendingPatients}
          rowKey="patient_id"
          empty={{ title: 'No pending patients', icon: Hourglass, text: 'Assign a patient to this doctor from Scan & Assign; they will appear here as pending.' }}
          columns={[
            { key: 'name', label: 'Patient', render: (p) => <PatientCell p={p} /> },
            { key: 'assigned_at', label: 'Assigned on', render: (p) => (p.assigned_at ? fmtDate(p.assigned_at) : '—') },
            {
              key: 'appointment', label: 'Appointment', render: (p) => (
                p.appointment ? (
                  <div>
                    <p className="font-semibold text-slate-800">{fmtDate(p.appointment.date)} · {p.appointment.time}</p>
                    <p className="text-xs text-slate-500">{p.appointment.reason || p.appointment.department || 'Consultation'} · {String(p.appointment.status).replace(/_/g, ' ')}</p>
                  </div>
                ) : <span className="text-xs text-slate-500">No appointment yet</span>
              ),
            },
            {
              key: 'actions', label: '', className: 'text-right', render: (p) => (
                <div className="flex justify-end gap-1">
                  <button className="btn-primary btn-sm" onClick={() => setVisit(p.patient_id)}><FilePlus2 className="h-3.5 w-3.5" /> New visit</button>
                  <Link to={`/hospital/patients/${p.patient_id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                </div>
              ),
            },
          ]}
        />
      </div>

      <div className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="flex items-center gap-2 font-bold text-slate-900"><BadgeCheck className="h-4 w-4 text-teal-600" /> Completed Patients</h3>
            <p className="mt-0.5 text-xs text-slate-500">Patients whose visit was recorded and appointment completed with Dr. {doctor.name}</p>
          </div>
          <Badge tone="teal">{completedPatients.length}</Badge>
        </div>
        <Table
          rows={completedPatients}
          rowKey="patient_id"
          empty={{ title: 'No completed patients yet', icon: BadgeCheck, text: 'Once Dr. ' + doctor.name + ' records a visit for a patient, they move here as completed.' }}
          columns={[
            { key: 'name', label: 'Patient', render: (p) => <PatientCell p={p} /> },
            { key: 'completed_at', label: 'Completed on', render: (p) => fmtDate(p.completed_at) },
            { key: 'last_visit', label: 'Last visit', render: (p) => fmtDate(p.last_visit) },
            { key: 'visits', label: 'Visits', render: (p) => <span className="font-semibold text-slate-800">{p.visits}</span> },
            { key: 'last_diagnosis', label: 'Last diagnosis', render: (p) => <span className="text-sm text-slate-600">{p.last_diagnosis || '—'}</span> },
            {
              key: 'actions', label: '', className: 'text-right', render: (p) => (
                <Link to={`/hospital/patients/${p.patient_id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
              ),
            },
          ]}
        />
      </div>

      {visit && (
        <EncounterModal
          patientId={visit}
          doctorId={doctor.id}
          onClose={() => setVisit(null)}
          onSaved={() => { setVisit(null); reload(); }}
        />
      )}
    </div>
  );
}
