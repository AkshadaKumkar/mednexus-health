import { useParams, Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { AlertTriangle, Droplet, HeartPulse, Phone, Pill, ShieldAlert, Lock, Fingerprint, Activity } from 'lucide-react';
import Logo from '../components/Logo';
import { useFetch } from '../lib/utils';
import { useAuth } from '../lib/auth';
import { PageLoader, Badge } from '../components/ui';

export default function Scan() {
  const { token } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const { data, error, loading } = useFetch(`/public/emergency/${token}`);

  useEffect(() => {
    if (user?.role === 'doctor') nav(`/doctor/scan?q=${encodeURIComponent(`/scan/${token}`)}`, { replace: true });
  }, [user, token, nav]);

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-5 py-3">
          <Logo />
          {!user && <Link to="/login" className="btn-secondary btn-sm">Clinician sign in</Link>}
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-5 py-8">
        {loading ? <PageLoader /> : error ? (
          <div className="card p-8 text-center">
            <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-3 text-xl font-bold">Card not recognised</h1>
            <p className="mt-1 text-slate-600">{error.message}. The card may have been reissued.</p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="card overflow-hidden">
              <div className="bg-gradient-to-r from-rose-600 to-red-500 p-5 text-white">
                <p className="flex items-center gap-2 text-xs font-bold tracking-widest uppercase"><Activity className="h-4 w-4" /> Medical emergency information</p>
                <h1 className="mt-2 flex items-center gap-3 text-2xl font-extrabold">
                  {data.photo && <img src={data.photo} alt="" className="h-12 w-12 rounded-full object-cover ring-2 ring-white/60" />}
                  {data.name}
                </h1>
                <p className="flex items-center gap-1.5 font-mono text-rose-100"><Fingerprint className="h-4 w-4" />{data.health_id}</p>
              </div>
              {data.emergencyPublic ? (
                <div className="space-y-5 p-5">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Box label="Blood group" value={data.blood_group || '—'} icon={Droplet} />
                    <Box label="Age / Sex" value={`${data.age ?? '—'} / ${data.gender?.[0] || '—'}`} />
                    <Box label="Organ donor" value={data.organ_donor ? 'Yes' : 'No'} icon={HeartPulse} />
                  </div>
                  <Block title="Allergies" icon={AlertTriangle} tone="text-rose-600">
                    {data.allergies.length ? data.allergies.map((a) => (
                      <div key={a.substance} className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2">
                        <span className="font-semibold text-rose-800">{a.substance}{a.reaction ? ` — ${a.reaction}` : ''}</span>
                        <Badge tone={a.severity === 'severe' ? 'red' : 'amber'}>{a.severity}</Badge>
                      </div>
                    )) : <p className="text-sm text-slate-500">No known allergies</p>}
                  </Block>
                  <Block title="Chronic conditions" icon={Activity} tone="text-violet-600">
                    <div className="flex flex-wrap gap-1.5">{data.conditions.length ? data.conditions.map((c) => <Badge key={c} tone="violet">{c}</Badge>) : <span className="text-sm text-slate-500">None recorded</span>}</div>
                  </Block>
                  <Block title="Current medications" icon={Pill} tone="text-sky-600">
                    <div className="flex flex-wrap gap-1.5">{data.medications.length ? data.medications.map((m) => <Badge key={m.name} tone="blue">{m.name} {m.dosage}</Badge>) : <span className="text-sm text-slate-500">None</span>}</div>
                  </Block>
                  {data.emergency_contact && (
                    <a href={`tel:${data.emergency_contact.phone}`} className="flex items-center justify-between rounded-xl bg-emerald-600 p-4 text-white shadow hover:bg-emerald-700">
                      <div>
                        <p className="text-xs font-semibold tracking-wide uppercase opacity-80">Emergency contact · {data.emergency_contact.relation}</p>
                        <p className="text-lg font-bold">{data.emergency_contact.name}</p>
                      </div>
                      <span className="flex items-center gap-2 font-bold"><Phone className="h-5 w-5" />{data.emergency_contact.phone}</span>
                    </a>
                  )}
                  <p className="text-center text-xs text-slate-500">This view has been logged and the patient will see it in their access history.</p>
                </div>
              ) : (
                <div className="p-8 text-center">
                  <Lock className="mx-auto h-10 w-10 text-slate-400" />
                  <p className="mt-3 font-semibold text-slate-800">Medical information is private</p>
                  <p className="mt-1 text-sm text-slate-600">This patient has not enabled a public emergency profile. Registered doctors can sign in to request consent or use audited emergency access.</p>
                </div>
              )}
            </div>
            {!user && (
              <div className="card flex flex-col items-center justify-between gap-3 p-5 sm:flex-row">
                <p className="text-sm text-slate-600">Are you a treating doctor? Sign in to view the full record with consent.</p>
                <Link to="/login" state={{ from: `/doctor/scan?q=${encodeURIComponent(`/scan/${token}`)}` }} className="btn-primary btn-sm">Doctor sign in</Link>
              </div>
            )}
            <p className="text-center text-xs font-semibold text-rose-600">In a life-threatening emergency call 108 / 112 immediately.</p>
          </div>
        )}
      </main>
    </div>
  );
}

function Box({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-[11px] font-semibold text-slate-500 uppercase">{label}</p>
      <p className="mt-1 flex items-center justify-center gap-1 text-lg font-extrabold text-slate-900">{Icon && <Icon className="h-4 w-4 text-rose-500" />}{value}</p>
    </div>
  );
}

function Block({ title, icon: Icon, tone, children }) {
  return (
    <div>
      <p className={`mb-2 flex items-center gap-1.5 text-sm font-bold ${tone}`}><Icon className="h-4 w-4" />{title}</p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
