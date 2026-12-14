import { Link } from 'react-router-dom';
import { LayoutDashboard, QrCode, ShieldCheck, CalendarDays, FileText, Bot, ArrowRight, Bell, Stethoscope, Pill, Siren } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useFetch, fmtDate, timeAgo } from '../../lib/utils';
import { PageHeader, Stat, Badge, StatusBadge, Alert, Empty, PageLoader } from '../../components/ui';
import AISummary from '../../components/AISummary';
import HealthCard from '../../components/HealthCard';
import VisitCalendar from '../../components/VisitCalendar';

export default function PatientDashboard() {
  const { user } = useAuth();
  const { data: rec } = useFetch('/patients/me/record');
  const { data: consents } = useFetch('/consents');
  const { data: appts } = useFetch('/appointments');
  if (!rec || !consents || !appts) return <PageLoader />;

  const pending = consents.filter((c) => c.status === 'pending');
  const active = consents.filter((c) => c.effective_status === 'approved');
  const upcoming = appts.filter((a) => ['requested', 'confirmed'].includes(a.status) && a.date >= new Date().toISOString().slice(0, 10));
  const activeMeds = rec.medications.filter((m) => m.status === 'active');
  const emergencyActive = active.filter((c) => c.emergency);

  return (
    <div className="space-y-6">
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} subtitle="Your connected health record at a glance" icon={LayoutDashboard}
        actions={<Link to="/patient/assistant" className="btn-primary"><Bot className="h-4 w-4" /> Ask health assistant</Link>} />

      {emergencyActive.map((c) => (
        <Alert key={c.id} tone="red" icon={Siren} title={`Emergency access by Dr. ${c.doctor_name}`}>
          {c.reason} · expires {fmtDate(c.expires_at)}. <Link to="/patient/consents" className="font-semibold underline">Review or revoke</Link>
        </Alert>
      ))}
      {pending.length > 0 && (
        <Alert tone="amber" icon={Bell} title={`${pending.length} doctor${pending.length > 1 ? 's are' : ' is'} requesting access to your records`}>
          {pending.map((c) => `Dr. ${c.doctor_name} (${c.hospital_name})`).join(', ')}. <Link to="/patient/consents" className="font-semibold underline">Review requests →</Link>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Hospital visits" value={rec.encounters.length} icon={Stethoscope} tone="sky" hint={rec.encounters[0] ? `Last: ${fmtDate(rec.encounters[0].date)}` : 'No visits yet'} />
        <Stat label="Active medications" value={activeMeds.length} icon={Pill} tone="violet" />
        <Stat label="Doctors with access" value={active.length} icon={ShieldCheck} tone="teal" hint="You control who sees your record" />
        <Stat label="Upcoming appointments" value={upcoming.length} icon={CalendarDays} tone="amber" hint={upcoming[0] ? `${fmtDate(upcoming[0].date)} · ${upcoming[0].time}` : undefined} />
      </div>

      <div className="card p-5">
        <VisitCalendar encounters={rec.encounters} title="My clinic visits" subtitle="How many times you visited a hospital or clinic — click a highlighted day for details." />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2"><AISummary patientId="me" /></div>
        <div className="space-y-6">
          <div className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">My Health Card</h3>
              <Link to="/patient/card" className="text-sm font-semibold text-sky-700 hover:underline">Open</Link>
            </div>
            <HealthCard patient={rec.patient} showActions={false} />
          </div>
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Upcoming appointments</h3>
              <Link to="/patient/appointments" className="text-sm font-semibold text-sky-700 hover:underline">Book</Link>
            </div>
            {upcoming.length ? upcoming.slice(0, 3).map((a) => (
              <div key={a.id} className="flex items-center justify-between border-t border-slate-100 py-2.5 first:border-0">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{a.hospital_name}</p>
                  <p className="text-xs text-slate-500">{fmtDate(a.date)} · {a.time}{a.doctor_name ? ` · Dr. ${a.doctor_name}` : ''}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            )) : <p className="text-sm text-slate-500">No upcoming appointments.</p>}
          </div>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Recent visits across hospitals</h3>
          <Link to="/patient/records" className="flex items-center gap-1 text-sm font-semibold text-sky-700 hover:underline">Full record <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {rec.encounters.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {rec.encounters.slice(0, 6).map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-center justify-between"><Badge tone={e.type === 'Emergency' ? 'red' : 'blue'}>{e.type}</Badge><span className="text-xs text-slate-500">{timeAgo(e.date)}</span></div>
                <p className="mt-2 font-semibold text-slate-800">{e.diagnosis || e.chief_complaint}</p>
                <p className="text-xs text-slate-500">Dr. {e.doctor_name} · {e.hospital_name}</p>
              </div>
            ))}
          </div>
        ) : <Empty title="No visits yet" text="When a doctor records a consultation, it will appear here." icon={FileText} />}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          [QrCode, 'Show your QR card', 'At any MedNexus hospital', '/patient/card'],
          [ShieldCheck, 'Manage consent', 'Approve, revoke, share code', '/patient/consents'],
          [FileText, 'Upload a report', 'Keep old reports in one place', '/patient/records'],
        ].map(([Icon, t, d, to]) => (
          <Link key={t} to={to} className="card flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600"><Icon className="h-5 w-5" /></div>
            <div><p className="font-semibold text-slate-900">{t}</p><p className="text-xs text-slate-500">{d}</p></div>
          </Link>
        ))}
      </div>
    </div>
  );
}
