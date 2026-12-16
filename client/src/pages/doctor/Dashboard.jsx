import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { LayoutDashboard, Users, Hourglass, ClipboardList, CalendarClock, Siren, ScanLine, ArrowRight } from 'lucide-react';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Badge, Empty, Avatar } from '../../components/ui';

export default function DoctorDashboard() {
  const { data } = useFetch('/doctor/dashboard');
  const nav = useNavigate();
  if (!data) return <PageLoader />;
  const { doctor, stats } = data;
  return (
    <div className="space-y-6">
      <PageHeader title={`Good day, Dr. ${doctor.name.split(' ')[0]}`} subtitle={`${doctor.specialization} · ${doctor.hospital?.name}, ${doctor.hospital?.city}`} icon={LayoutDashboard}
        actions={<Link to="/doctor/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan / find patient</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Active patients" value={stats.activePatients} icon={Users} tone="sky" />
        <Stat label="Pending consent" value={stats.pendingRequests} icon={Hourglass} tone="amber" />
        <Stat label="Visits this month" value={stats.encountersThisMonth} icon={ClipboardList} tone="teal" />
        <Stat label="Today's appointments" value={stats.todayAppointments} icon={CalendarClock} tone="violet" />
        <Stat label="Emergency accesses" value={stats.emergencyAccesses} icon={Siren} tone="rose" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <h3 className="mb-4 font-semibold text-slate-900">Consultations — last 12 months</h3>
          {data.activity.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.activity} margin={{ left: -20 }}>
                <defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#60a5fa" /><stop offset="100%" stopColor="#bfdbfe" /></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="visits" fill="url(#g1)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty title="No consultations yet" />}
        </div>
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Upcoming appointments</h3>
            <Link to="/doctor/appointments" className="text-sm font-semibold text-sky-700 hover:underline">All</Link>
          </div>
          {data.appointments.length ? data.appointments.map((a) => (
            <button key={a.id} onClick={() => nav(`/doctor/scan?q=${a.health_id}`)} className="flex w-full items-center gap-3 border-t border-slate-100 py-3 text-left first:border-0 hover:bg-slate-50">
              <Avatar name={a.patient_name} className="h-9 w-9 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{a.patient_name}</p>
                <p className="truncate text-xs text-slate-500">{a.reason}</p>
              </div>
              <div className="text-right text-xs"><p className="font-semibold text-slate-700">{a.time}</p><p className="text-slate-500">{fmtDate(a.date)}</p></div>
            </button>
          )) : <p className="text-sm text-slate-500">No upcoming confirmed appointments.</p>}
        </div>
      </div>
      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Recent consultations</h3>
          <Link to="/doctor/patients" className="flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline">My patients <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {data.recentEncounters.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.recentEncounters.map((e) => (
              <Link key={e.id} to={`/doctor/patients/${e.patient_id}`} className="rounded-xl border border-slate-200 p-4 transition hover:border-sky-200 hover:shadow-md">
                <div className="flex items-center justify-between"><Badge tone={e.type === 'Emergency' ? 'red' : 'blue'}>{e.type}</Badge><span className="text-xs text-slate-500">{fmtDate(e.date)}</span></div>
                <p className="mt-2 font-semibold text-slate-800">{e.patient_name}</p>
                <p className="text-sm text-slate-500">{e.diagnosis}</p>
              </Link>
            ))}
          </div>
        ) : <Empty title="No consultations recorded" />}
      </div>
    </div>
  );
}
