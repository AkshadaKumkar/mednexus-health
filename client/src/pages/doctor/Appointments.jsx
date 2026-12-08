import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarDays, CheckCircle2, UserX, FolderOpen } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate, today } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge } from '../../components/ui';

export default function DoctorAppointments() {
  const { data, reload } = useFetch('/appointments');
  const nav = useNavigate();
  if (!data) return <PageLoader />;
  const set = async (a, status) => {
    try {
      await api.patch(`/appointments/${a.id}`, { status });
      toast.success(`Marked ${status.replace('_', ' ')}`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <PageHeader title="Appointments" subtitle="Visits assigned to you by your hospital desk" icon={CalendarDays} />
      <div className="card">
        <Table
          rows={data}
          empty={{ title: 'No appointments assigned', icon: CalendarDays }}
          columns={[
            { key: 'date', label: 'When', render: (a) => <div><p className="font-semibold">{fmtDate(a.date)}</p><p className="text-xs text-slate-500">{a.time}</p></div> },
            { key: 'patient_name', label: 'Patient', render: (a) => <div><p className="font-semibold">{a.patient_name}</p><p className="font-mono text-xs text-slate-500">{a.health_id}</p></div> },
            { key: 'reason', label: 'Reason', render: (a) => <div><p>{a.reason}</p><p className="text-xs text-slate-500">{a.department}</p></div> },
            { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            {
              key: 'actions', label: '', className: 'text-right', render: (a) => (
                <div className="flex justify-end gap-1">
                  <button className="btn-ghost btn-sm" onClick={() => nav(`/doctor/scan?q=${a.health_id}`)}><FolderOpen className="h-3.5 w-3.5" /> Record</button>
                  {a.status === 'confirmed' && a.date <= today() && (
                    <>
                      <button className="btn-ghost btn-sm text-emerald-700" onClick={() => set(a, 'completed')}><CheckCircle2 className="h-3.5 w-3.5" /> Done</button>
                      <button className="btn-ghost btn-sm text-slate-500" onClick={() => set(a, 'no_show')}><UserX className="h-3.5 w-3.5" /> No-show</button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
