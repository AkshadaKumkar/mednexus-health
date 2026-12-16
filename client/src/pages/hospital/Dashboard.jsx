import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Building2, Stethoscope, UserCheck, Users, ClipboardList, CalendarClock, Siren, UserPlus } from 'lucide-react';
import { useFetch } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Empty, Badge } from '../../components/ui';

export const COLORS = ['#60a5fa', '#3b82f6', '#93c5fd', '#bfdbfe', '#f59e0b', '#8b5cf6', '#64748b'];

export default function HospitalDashboard() {
  const { data } = useFetch('/hospital/dashboard');
  if (!data) return <PageLoader />;
  const { hospital: h, stats } = data;
  return (
    <div className="space-y-6">
      <PageHeader title={h.name} subtitle={`${h.type} · ${h.city}, ${h.state} · Code ${h.code}`} icon={Building2}
        actions={<Link to="/hospital/patients" className="btn-primary"><UserPlus className="h-4 w-4" /> Register walk-in patient</Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Active doctors" value={stats.doctors} icon={Stethoscope} tone="sky" />
        <Stat label="Doctors to verify" value={stats.pendingDoctors} icon={UserCheck} tone="amber" />
        <Stat label="Patients served" value={stats.patientsServed} icon={Users} tone="teal" />
        <Stat label="Total visits" value={stats.encounters} icon={ClipboardList} tone="violet" />
        <Stat label="Appointment requests" value={stats.pendingAppointments} icon={CalendarClock} tone="amber" />
        <Stat label="Break-glass events" value={stats.emergencyAccesses} icon={Siren} tone="rose" />
      </div>
      <div className="card p-5">
        <h3 className="mb-4 font-semibold text-slate-900">Visits per month</h3>
        {data.visitsByMonth.length ? (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data.visitsByMonth} margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="month" fontSize={11} />
              <YAxis allowDecimals={false} fontSize={11} />
              <Tooltip cursor={{ fill: '#eff6ff' }} />
              <Bar dataKey="visits" fill="#60a5fa" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Empty title="No visits yet" />}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-4 font-semibold text-slate-900">Visit types</h3>
          {data.visitsByType.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.visitsByType} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                  {data.visitsByType.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : <Empty title="No data" />}
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold text-slate-900">Top diagnoses</h3>
          {data.topDiagnoses.length ? (
            <div className="space-y-3">
              {data.topDiagnoses.map((d, i) => {
                const max = data.topDiagnoses[0].value;
                return (
                  <div key={d.name} className="flex items-center gap-3">
                    <span className="w-40 truncate text-sm text-slate-700 sm:w-56">{d.name}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: COLORS[i % COLORS.length] }} /></div>
                    <Badge>{d.value}</Badge>
                  </div>
                );
              })}
            </div>
          ) : <Empty title="No diagnoses recorded" />}
        </div>
      </div>
    </div>
  );
}
