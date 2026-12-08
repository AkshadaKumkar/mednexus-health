import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Check, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Tabs } from '../../components/ui';

export default function HospitalAppointments() {
  const { data, reload } = useFetch('/appointments');
  const { data: doctors } = useFetch('/hospital/doctors');
  const [tab, setTab] = useState('requested');
  const [assign, setAssign] = useState({});
  if (!data || !doctors) return <PageLoader />;
  const active = doctors.filter((d) => d.status === 'active');
  const rows = tab === 'all' ? data : data.filter((a) => a.status === tab);
  const update = async (a, body, msg) => {
    try {
      await api.patch(`/appointments/${a.id}`, body);
      toast.success(msg);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const count = (s) => data.filter((a) => a.status === s).length;
  return (
    <div>
      <PageHeader title="Appointment Desk" subtitle="Assign doctors and confirm patient bookings" icon={CalendarDays} />
      <div className="card">
        <div className="px-4 pt-2">
          <Tabs value={tab} onChange={setTab} tabs={[
            { id: 'requested', label: 'Requests', count: count('requested') },
            { id: 'confirmed', label: 'Confirmed', count: count('confirmed') },
            { id: 'completed', label: 'Completed', count: count('completed') },
            { id: 'all', label: 'All', count: data.length },
          ]} />
        </div>
        <Table
          rows={rows}
          empty={{ title: 'Nothing here', icon: CalendarDays }}
          columns={[
            { key: 'date', label: 'When', render: (a) => <div><p className="font-semibold">{fmtDate(a.date)}</p><p className="text-xs text-slate-500">{a.time}</p></div> },
            { key: 'patient_name', label: 'Patient', render: (a) => <div><p className="font-semibold">{a.patient_name}</p><p className="text-xs text-slate-500">{a.health_id} · {a.patient_phone}</p></div> },
            { key: 'reason', label: 'Reason', render: (a) => <div><p>{a.reason}</p><p className="text-xs text-slate-500">{a.department}</p></div> },
            {
              key: 'doctor', label: 'Doctor', render: (a) => a.status === 'requested' ? (
                <select className="input py-1.5 text-xs" value={assign[a.id] ?? a.doctor_id ?? ''} onChange={(e) => setAssign({ ...assign, [a.id]: e.target.value })}>
                  <option value="">Assign doctor…</option>
                  {active.map((d) => <option key={d.id} value={d.id}>Dr. {d.name} ({d.specialization})</option>)}
                </select>
              ) : a.doctor_name ? `Dr. ${a.doctor_name}` : '—',
            },
            { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            {
              key: 'actions', label: '', className: 'text-right', render: (a) => a.status === 'requested' && (
                <div className="flex justify-end gap-1">
                  <button className="btn-primary btn-sm" onClick={() => {
                    const doc = assign[a.id] ?? a.doctor_id;
                    if (!doc) return toast.error('Assign a doctor first');
                    update(a, { status: 'confirmed', doctor_id: Number(doc) }, 'Appointment confirmed — patient notified');
                  }}><Check className="h-3.5 w-3.5" /> Confirm</button>
                  <button className="btn-ghost btn-sm text-rose-600" onClick={() => update(a, { status: 'cancelled' }, 'Appointment declined')}><X className="h-3.5 w-3.5" /></button>
                </div>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
