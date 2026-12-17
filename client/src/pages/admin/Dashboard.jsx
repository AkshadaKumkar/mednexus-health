import { Link } from 'react-router-dom';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, BarChart, Bar } from 'recharts';
import { LayoutDashboard, Building2, Stethoscope, Users, ClipboardList, FileLock2, KeyRound, Siren, ScrollText, Radio, Cpu, FlaskConical } from 'lucide-react';
import { useFetch, fmtDateTime } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Empty, Badge, Alert } from '../../components/ui';
import { COLORS } from '../hospital/Dashboard';

export default function AdminDashboard() {
  const { data } = useFetch('/admin/dashboard');
  if (!data) return <PageLoader />;
  const s = data.stats;
  return (
    <div className="space-y-6">
      <PageHeader title="Network Overview" subtitle="MedNexus national health network at a glance" icon={LayoutDashboard}
        actions={<div className="flex gap-2"><Badge tone="green" icon={Radio}>{s.online} online now</Badge><Badge tone="violet" icon={Cpu}>{data.ai}</Badge></div>} />
      {s.pendingHospitals > 0 && (
        <Alert tone="amber" icon={Building2} title={`${s.pendingHospitals} hospital${s.pendingHospitals > 1 ? 's' : ''} awaiting verification`}>
          <Link to="/admin/hospitals" className="font-semibold underline">Review registrations →</Link>
        </Alert>
      )}
      {s.pendingLabs > 0 && (
        <Alert tone="blue" icon={FlaskConical} title={`${s.pendingLabs} laborator${s.pendingLabs > 1 ? 'ies' : 'y'} awaiting approval`}>
          <Link to="/admin/labs" className="font-semibold underline">Review laboratories →</Link>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Approved hospitals" value={s.hospitals} icon={Building2} tone="sky" />
        <Stat label="Partner laboratories" value={s.labs} icon={FlaskConical} tone="teal" />
        <Stat label="Active doctors" value={s.doctors} icon={Stethoscope} tone="teal" />
        <Stat label="Patients (Health IDs)" value={s.patients} icon={Users} tone="violet" />
        <Stat label="Clinical encounters" value={s.encounters} icon={ClipboardList} tone="slate" />
        <Stat label="Encrypted documents" value={s.documents} icon={FileLock2} tone="teal" />
        <Stat label="Active consents" value={s.activeConsents} icon={KeyRound} tone="sky" />
        <Stat label="Break-glass events" value={s.emergencyAccesses} icon={Siren} tone="rose" />
        <Stat label="Audit ledger entries" value={s.auditEntries} icon={ScrollText} tone="amber" />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <h3 className="mb-4 font-semibold text-slate-900">Registrations (12 months)</h3>
          {data.registrations.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.registrations} margin={{ left: -20 }}>
                <defs>
                  <linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4fc3f7" stopOpacity={0.35} /><stop offset="100%" stopColor="#4fc3f7" stopOpacity={0} /></linearGradient>
                  <linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8fdcfb" stopOpacity={0.4} /><stop offset="100%" stopColor="#8fdcfb" stopOpacity={0} /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="patients" stroke="#4fc3f7" fill="url(#gp)" strokeWidth={2} />
                <Area type="monotone" dataKey="doctors" stroke="#8fdcfb" fill="url(#gd)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <Empty title="No registrations" />}
        </div>
        <div className="card p-5">
          <h3 className="mb-4 font-semibold text-slate-900">Consent outcomes</h3>
          {data.consentMix.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={data.consentMix} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
                  {data.consentMix.map((c, i) => <Cell key={i} fill={c.name === 'emergency' ? '#f43f5e' : COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12, textTransform: 'capitalize' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : <Empty title="No consents yet" />}
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-1 font-semibold text-slate-900">Cross-hospital continuity</h3>
          <p className="mb-4 text-xs text-slate-500">Unique patients and visits per hospital, all on one shared record</p>
          {data.crossHospital.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.crossHospital} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} fontSize={11} />
                <YAxis type="category" dataKey="name" width={140} fontSize={11} />
                <Tooltip cursor={{ fill: '#f1f5f9' }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="patients" fill="#8b5cf6" radius={[0, 4, 4, 0]} />
                <Bar dataKey="visits" fill="#4fc3f7" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty title="No visits yet" />}
        </div>
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Recent break-glass access</h3>
            <Link to="/admin/audit" className="text-xs font-semibold text-sky-700 hover:underline">Full ledger →</Link>
          </div>
          {data.recentEmergency.length ? (
            <ul className="space-y-3">
              {data.recentEmergency.map((e, i) => {
                let reason = '';
                try { reason = JSON.parse(e.details)?.reason || ''; } catch { /* plain text */ }
                return (
                  <li key={i} className="flex gap-3 rounded-xl border border-rose-100 bg-rose-50/50 p-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600"><Siren className="h-4 w-4" /></div>
                    <div className="min-w-0 text-sm">
                      <p><span className="font-semibold">{e.actor_name}</span> accessed <span className="font-semibold">{e.patient}</span></p>
                      <p className="truncate text-xs text-slate-500">{e.hospital} · {fmtDateTime(e.ts)}</p>
                      {reason && <p className="mt-1 text-xs text-rose-700">“{reason}”</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <Empty title="No emergency access" text="Break-glass events will appear here instantly." icon={Siren} />}
        </div>
      </div>
    </div>
  );
}
