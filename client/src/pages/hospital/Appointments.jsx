import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarDays, Check, X, Phone, Eye, FilePlus2, Hourglass, BadgeCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Tabs, Badge } from '../../components/ui';
import { EncounterModal } from '../doctor/PatientView';

export default function HospitalAppointments() {
  const { data, reload } = useFetch('/appointments');
  const { data: doctors } = useFetch('/hospital/doctors');
  const { data: pending, reload: reloadPending } = useFetch('/hospital/pending-patients');
  const { data: completedPatients, reload: reloadCompleted } = useFetch('/hospital/completed-patients');
  const [tab, setTab] = useState('pending');
  const [assign, setAssign] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [visit, setVisit] = useState(null);
  if (!data || !doctors || !pending || !completedPatients) return <PageLoader />;
  const active = doctors.filter((d) => d.status === 'active');
  const rows = tab === 'rejected'
    ? data.filter((a) => ['rejected', 'cancelled'].includes(a.status))
    : data.filter((a) => a.status === tab);
  const shownApptIds = new Set([
    ...pending.map((p) => p.appointment?.id).filter(Boolean),
    ...completedPatients.map((p) => p.appointment?.id).filter(Boolean),
  ]);
  const totalRows = [
    ...pending.map((p) => ({
      key: `pending-${p.patient_id}-${p.doctor.id}`,
      when: { date: p.appointment?.date || p.assigned_at, time: p.appointment?.time || '' },
      patient_id: p.patient_id,
      patient_name: p.name,
      health_id: p.health_id,
      patient_phone: p.phone,
      detail: p.appointment
        ? `${p.appointment.reason || p.appointment.department || 'Consultation'} · ${String(p.appointment.status).replace(/_/g, ' ')}`
        : 'Pending visit · assigned at front desk',
      doctor_name: p.doctor.name,
      doctor_spec: p.doctor.specialization,
      status: 'pending',
    })),
    ...completedPatients.map((p) => ({
      key: `completed-${p.patient_id}-${p.doctor.id}`,
      when: { date: p.completed_at, time: '' },
      patient_id: p.patient_id,
      patient_name: p.name,
      health_id: p.health_id,
      patient_phone: p.phone,
      detail: p.last_diagnosis ? `Visit completed · ${p.last_diagnosis}` : 'Visit completed',
      doctor_name: p.doctor.name,
      doctor_spec: p.doctor.specialization,
      status: 'completed',
    })),
    ...data.filter((a) => !shownApptIds.has(a.id)).map((a) => ({
      key: `apt-${a.id}`,
      when: { date: a.date, time: a.time },
      patient_id: a.patient_id,
      patient_name: a.patient_name,
      health_id: a.health_id,
      patient_phone: a.patient_phone,
      detail: `${a.reason || 'Consultation'} · ${a.department || 'General'}`,
      doctor_name: a.doctor_name,
      doctor_spec: a.specialization,
      status: a.status,
    })),
  ].sort((a, b) => String(b.when.date || '').localeCompare(String(a.when.date || '')));
  const reloadAll = () => { reload(); reloadPending(); reloadCompleted(); };
  const update = async (a, body, msg) => {
    setBusyId(a.id);
    try {
      await api.patch(`/appointments/${a.id}`, body);
      toast.success(msg);
      reloadAll();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusyId(null);
    }
  };
  const reject = (a) => {
    if (!confirm(`Reject the appointment request from ${a.patient_name || 'this patient'} (${fmtDate(a.date)} · ${a.time})? The patient will be notified.`)) return;
    update(a, { status: 'rejected' }, 'Appointment rejected — patient notified');
  };
  const confirmAppointment = (a) => {
    const doc = assign[a.id] ?? a.doctor_id;
    if (!doc) return toast.error('Select a doctor before confirming');
    const picked = active.find((d) => String(d.id) === String(doc));
    update(a, { status: 'confirmed', doctor_id: Number(doc) }, picked ? `Appointment confirmed — patient assigned to Dr. ${picked.name}` : 'Appointment confirmed — patient notified');
  };
  const count = (s) => data.filter((a) => a.status === s).length;
  return (
    <div>
      <PageHeader title="Appointment Desk" subtitle="Pending patients, requests and bookings — pending clears when the assigned doctor's visit is saved" icon={CalendarDays} />
      <div className="card">
        <div className="px-4 pt-2">
          <Tabs value={tab} onChange={setTab} tabs={[
            { id: 'pending', label: 'Pending', count: pending.length },
            { id: 'requested', label: 'Requests', count: count('requested') },
            { id: 'confirmed', label: 'Confirmed', count: count('confirmed') },
            { id: 'completed', label: 'Completed', count: completedPatients.length },
            { id: 'rejected', label: 'Rejected', count: data.filter((a) => ['rejected', 'cancelled'].includes(a.status)).length },
            { id: 'total', label: 'Total', count: totalRows.length },
          ]} />
        </div>
        {tab === 'pending' ? (
          <Table
            rows={pending}
            rowKey={(p) => `${p.patient_id}-${p.doctor.id}`}
            empty={{ title: 'No pending patients', icon: Hourglass, text: 'Patients assigned to a doctor or waiting on a confirmed appointment appear here until a visit is recorded.' }}
            columns={[
              {
                key: 'patient_name', label: 'Patient', render: (p) => (
                  <div>
                    <Link to={`/hospital/patients/${p.patient_id}`} className="font-semibold hover:text-blue-700 hover:underline">{p.name}</Link>
                    <p className="font-mono text-xs text-slate-500">{p.health_id}</p>
                    {p.phone && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-700">{p.phone}</span>
                        <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 ring-inset hover:bg-teal-100" aria-label={`Call ${p.name}`}>
                          <Phone className="h-3 w-3" /> Call
                        </a>
                      </div>
                    )}
                  </div>
                ),
              },
              {
                key: 'doctor', label: 'Assigned doctor', render: (p) => (
                  <div>
                    <p className="font-semibold text-slate-800">Dr. {p.doctor.name}</p>
                    <p className="text-xs text-slate-500">{p.doctor.specialization}</p>
                  </div>
                ),
              },
              {
                key: 'appointment', label: 'Appointment', render: (p) => (
                  p.appointment ? (
                    <div>
                      <p className="font-semibold text-slate-800">{fmtDate(p.appointment.date)} · {p.appointment.time}</p>
                      <p className="text-xs text-slate-500">{p.appointment.reason || p.appointment.department || 'Consultation'} · {String(p.appointment.status).replace(/_/g, ' ')}</p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-xs text-slate-500">No appointment yet</p>
                      <p className="text-xs text-slate-400">{p.assigned_at ? `Assigned on ${fmtDate(p.assigned_at)}` : 'Assigned at front desk'}</p>
                    </div>
                  )
                ),
              },
              { key: 'status', label: 'Status', render: () => <Badge tone="amber" icon={Hourglass}>Pending</Badge> },
              {
                key: 'actions', label: '', className: 'text-right', render: (p) => (
                  <div className="flex justify-end gap-1">
                    <button className="btn-primary btn-sm" onClick={() => setVisit(p)}><FilePlus2 className="h-3.5 w-3.5" /> New visit</button>
                    <Link to={`/hospital/patients/${p.patient_id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                  </div>
                ),
              },
            ]}
          />
        ) : tab === 'completed' ? (
          <Table
            rows={completedPatients}
            rowKey={(p) => `${p.patient_id}-${p.doctor.id}`}
            empty={{ title: 'No completed patients yet', icon: BadgeCheck, text: 'Once a visit is saved for a pending patient, they appear here as completed.' }}
            columns={[
              {
                key: 'patient_name', label: 'Patient', render: (p) => (
                  <div>
                    <Link to={`/hospital/patients/${p.patient_id}`} className="font-semibold hover:text-blue-700 hover:underline">{p.name}</Link>
                    <p className="font-mono text-xs text-slate-500">{p.health_id}</p>
                    {p.phone && <p className="text-xs font-semibold text-slate-600">{p.phone}</p>}
                  </div>
                ),
              },
              {
                key: 'doctor', label: 'Doctor', render: (p) => (
                  <div>
                    <p className="font-semibold text-slate-800">Dr. {p.doctor.name}</p>
                    <p className="text-xs text-slate-500">{p.doctor.specialization}</p>
                  </div>
                ),
              },
              {
                key: 'completed_at', label: 'Completed on', render: (p) => (
                  <div>
                    <p className="font-semibold text-slate-800">{fmtDate(p.completed_at)}</p>
                    {p.appointment && <p className="text-xs text-slate-500">Appointment {fmtDate(p.appointment.date)} · {p.appointment.time}</p>}
                  </div>
                ),
              },
              { key: 'last_visit', label: 'Last visit', render: (p) => fmtDate(p.last_visit) },
              { key: 'visits', label: 'Visits', render: (p) => <span className="font-semibold text-slate-800">{p.visits}</span> },
              { key: 'last_diagnosis', label: 'Last diagnosis', render: (p) => <span className="text-sm text-slate-600">{p.last_diagnosis || '—'}</span> },
              { key: 'status', label: 'Status', render: () => <Badge tone="teal" icon={BadgeCheck}>Completed</Badge> },
              {
                key: 'actions', label: '', className: 'text-right', render: (p) => (
                  <Link to={`/hospital/patients/${p.patient_id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                ),
              },
            ]}
          />
        ) : tab === 'total' ? (
          <Table
            rows={totalRows}
            rowKey={(r) => r.key}
            empty={{ title: 'Nothing here yet', icon: CalendarDays, text: 'Pending patients, completed visits and appointment requests all appear here together.' }}
            columns={[
              {
                key: 'when', label: 'When', render: (r) => (
                  <div>
                    <p className="font-semibold">{fmtDate(r.when.date)}</p>
                    {r.when.time && <p className="text-xs text-slate-500">{r.when.time}</p>}
                  </div>
                ),
              },
              {
                key: 'patient_name', label: 'Patient', render: (r) => (
                  <div>
                    <Link to={`/hospital/patients/${r.patient_id}`} className="font-semibold hover:text-blue-700 hover:underline">{r.patient_name}</Link>
                    <p className="font-mono text-xs text-slate-500">{r.health_id}</p>
                    {r.patient_phone && <p className="text-xs font-semibold text-slate-600">{r.patient_phone}</p>}
                  </div>
                ),
              },
              { key: 'detail', label: 'Details', render: (r) => <p className="text-sm text-slate-700">{r.detail}</p> },
              {
                key: 'doctor', label: 'Doctor', render: (r) => r.doctor_name ? (
                  <div>
                    <p className="font-semibold text-slate-800">Dr. {r.doctor_name}</p>
                    {r.doctor_spec && <p className="text-xs text-slate-500">{r.doctor_spec}</p>}
                  </div>
                ) : <span className="text-xs text-slate-500">Not assigned</span>,
              },
              {
                key: 'status', label: 'Status', render: (r) => r.status === 'pending'
                  ? <Badge tone="amber" icon={Hourglass}>Pending</Badge>
                  : r.status === 'completed'
                    ? <Badge tone="teal" icon={BadgeCheck}>Completed</Badge>
                    : <StatusBadge status={r.status} />,
              },
              {
                key: 'actions', label: '', className: 'text-right', render: (r) => (
                  <Link to={`/hospital/patients/${r.patient_id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                ),
              },
            ]}
          />
        ) : (
          <Table
            rows={rows}
            empty={{ title: 'Nothing here', icon: CalendarDays }}
            columns={[
              { key: 'date', label: 'When', render: (a) => <div><p className="font-semibold">{fmtDate(a.date)}</p><p className="text-xs text-slate-500">{a.time}</p></div> },
              {
                key: 'patient_name', label: 'Patient', render: (a) => (
                  <div>
                    <p className="font-semibold">{a.patient_name}</p>
                    <p className="text-xs text-slate-500">{a.health_id}</p>
                    {a.patient_phone && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-700">{a.patient_phone}</span>
                        <a href={`tel:${a.patient_phone}`} className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 ring-inset hover:bg-teal-100" aria-label={`Call ${a.patient_name}`}>
                          <Phone className="h-3 w-3" /> Call
                        </a>
                      </div>
                    )}
                  </div>
                ),
              },
              { key: 'reason', label: 'Reason', render: (a) => <div><p>{a.reason}</p><p className="text-xs text-slate-500">{a.department || 'General'}</p></div> },
              {
                key: 'doctor', label: 'Doctor', render: (a) => a.status === 'requested' ? (
                  <select className="input py-1.5 text-xs" value={assign[a.id] ?? a.doctor_id ?? ''} onChange={(e) => setAssign({ ...assign, [a.id]: e.target.value })}>
                    <option value="">Select doctor…</option>
                    {active.map((d) => <option key={d.id} value={d.id}>Dr. {d.name} ({d.specialization})</option>)}
                  </select>
                ) : a.doctor_name ? `Dr. ${a.doctor_name}` : '—',
              },
              { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
              {
                key: 'actions', label: '', className: 'text-right', render: (a) => a.status === 'requested' && (
                  <div className="flex justify-end gap-1">
                    <button className="btn-primary btn-sm" disabled={busyId === a.id} onClick={() => confirmAppointment(a)}><Check className="h-3.5 w-3.5" /> Confirm</button>
                    <button className="btn-secondary btn-sm text-rose-600 hover:bg-rose-50" disabled={busyId === a.id} onClick={() => reject(a)}><X className="h-3.5 w-3.5" /> Reject</button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
      {visit && (
        <EncounterModal
          patientId={visit.patient_id}
          doctorId={visit.doctor.id}
          onClose={() => setVisit(null)}
          onSaved={() => { setVisit(null); reloadAll(); }}
        />
      )}
    </div>
  );
}
