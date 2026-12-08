import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LogIn, UserRound, Stethoscope, Building2, ShieldCheck, Lock } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, HOME } from '../lib/auth';
import { Field } from '../components/ui';

const DEMO = [
  { label: 'Patient', icon: UserRound, email: 'rahul@mednexus.health', password: 'Patient@123' },
  { label: 'Doctor', icon: Stethoscope, email: 'dr.ananya@lifeline.in', password: 'Doctor@123' },
  { label: 'Hospital', icon: Building2, email: 'admin@lifeline.in', password: 'Hospital@123' },
  { label: 'Network Admin', icon: ShieldCheck, email: 'admin@mednexus.health', password: 'Admin@123' },
];

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const me = await login(form.email, form.password);
      toast.success(`Welcome, ${me.name.split(' ')[0]}`);
      nav(loc.state?.from || HOME[me.role], { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your MedNexus account">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input type="email" className="input" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></Field>
        <Field label="Password"><input type="password" className="input" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></Field>
        <button className="btn-primary w-full py-2.5" disabled={busy}><LogIn className="h-4 w-4" /> {busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-600">New to MedNexus? <Link to="/register" className="font-semibold text-sky-700 hover:underline">Create an account</Link></p>
      <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <p className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">Demo accounts — click to fill</p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map((d) => (
            <button key={d.label} type="button" onClick={() => setForm({ email: d.email, password: d.password })} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50">
              <d.icon className="h-4 w-4 text-sky-600" /> {d.label}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}

export function AuthShell({ title, subtitle, children, wide }) {
  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-[44%] flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-sky-950 to-teal-900 p-12 text-white lg:flex">
        <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-teal-500/20 blur-3xl" />
        <div className="relative"><Logo light /></div>
        <div className="relative">
          <h2 className="text-4xl leading-tight font-extrabold">Your health history,<br />connected and protected.</h2>
          <p className="mt-4 max-w-md text-slate-300">Consent-based record sharing across hospitals with AI summaries, emergency access and a tamper-evident audit trail.</p>
          <div className="mt-8 space-y-3 text-sm text-slate-200">
            {['AES-256 encrypted documents', 'Hash-chained audit ledger', 'Patient-controlled consent', 'HL7 FHIR R4 interoperability'].map((t) => (
              <p key={t} className="flex items-center gap-2"><Lock className="h-4 w-4 text-teal-300" />{t}</p>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-slate-400">© {new Date().getFullYear()} MedNexus Health Network</p>
      </div>
      <div className="flex flex-1 items-start justify-center overflow-y-auto bg-slate-50 px-5 py-10 lg:items-center">
        <div className={wide ? 'w-full max-w-2xl' : 'w-full max-w-md'}>
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 mb-7 text-slate-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
