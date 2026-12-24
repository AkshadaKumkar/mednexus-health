import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Check, X, Phone } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Tabs } from '../../components/ui';

export default function HospitalAppointments() {
  const { data, reload } = useFetch('/appointments');
  const { data: doctors } = useFetch('/hospital/doctors');
  const [tab, setTab] = useState('requested');
  const [assign, setAssign] = useState({});
  const [busyId, setBusyId] = useState(null);
  if (!data || !doctors) return <PageLoader />;
  const active = doctors.filter((d) => d.status === 'active');
  const rows = tab === 'all'
    ? data
    : tab === 'rejected'
      ? data.filter((a) => ['rejected', 'cancelled'].includes(a.status))
      : data.filter((a) => a.status === tab);
  const update = async (a, body, msg) => {
    setBusyId(a.id);
    try {
      await api.patch(`/appointments/${a.id}`, body);
      toast.success(msg);
      reload();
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
      <PageHeader title="Appointment Desk" subtitle="Review requests, assign a doctor and confirm bookings — confirming replaces the patient's current assigned doctor" icon={CalendarDays} />
      <div className="card">
        <div className="px-4 pt-2">
          <Tabs value={tab} onChange={setTab} tabs={[
            { id: 'requested', label: 'Requests', count: count('requested') },
            { id: 'confirmed', label: 'Confirmed', count: count('confirmed') },
            { id: 'completed', label: 'Completed', count: count('completed') },
            { id: 'rejected', label: 'Rejected', count: data.filter((a) => ['rejected', 'cancelled'].includes(a.status)).length },
            { id: 'all', label: 'All', count: data.length },
          ]} />
        </div>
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
      </div>
    </div>
  );
}
