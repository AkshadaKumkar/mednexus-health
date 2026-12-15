import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LogIn, UserRound, Stethoscope, Building2, FlaskConical, ShieldCheck, Lock, Smartphone, KeyRound } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, HOME } from '../lib/auth';
import { api } from '../lib/api';
import { Field } from '../components/ui';

const DEMO = [
  { label: 'Patient', icon: UserRound, email: 'rahul@mednexus.health', password: 'Patient@123' },
  { label: 'Doctor', icon: Stethoscope, email: 'dr.ananya@lifeline.in', password: 'Doctor@123' },
  { label: 'Hospital', icon: Building2, email: 'admin@lifeline.in', password: 'Hospital@123' },
  { label: 'Lab', icon: FlaskConical, email: 'lab@primedx.in', password: 'Lab@123' },
  { label: 'Network Admin', icon: ShieldCheck, email: 'admin@mednexus.health', password: 'Admin@123' },
];

const ROLE_LOGIN = {
  patient: { title: 'Patient login', sub: 'Sign in to see your health card, basic details and upload documents.' },
  doctor: { title: 'Doctor login', sub: 'Sign in with your email and password to open your patient list.' },
  hospital: { title: 'Hospital login', sub: 'Sign in with your hospital administrator account (email, Hospital ID or license number).' },
  lab: { title: 'Lab login', sub: 'Sign in with your Lab ID, license number or email.' },
};

export default function Login() {
  const { login, loginOtp } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const roleCtx = ROLE_LOGIN[new URLSearchParams(loc.search).get('role')];
  const [mode, setMode] = useState('password');
  const [form, setForm] = useState({ email: '', password: '', phone: '', code: '' });
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [otp, setOtp] = useState(null);

  const sendOtp = async () => {
    if (form.phone.replace(/\D/g, '').length < 10) return toast.error('Enter a valid 10-digit mobile number');
    setSending(true);
    try {
      const r = await api.post('/auth/otp/send', { phone: form.phone, purpose: 'login' });
      setOtp(r);
      toast.success(`OTP sent — valid for ${Math.round(r.expires_in / 60)} minutes`);
    } catch (err) {
      setOtp(null);
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const me = mode === 'password' ? await login(form.email, form.password) : await loginOtp(form.phone, form.code);
      toast.success(`Welcome, ${me.name.split(' ')[0]}`);
      nav(loc.state?.from || HOME[me.role], { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={roleCtx?.title || 'Welcome back'} subtitle={roleCtx?.sub || 'Sign in to your MedNexus account'}>
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        <button type="button" onClick={() => setMode('password')} className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${mode === 'password' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
          <KeyRound className="h-4 w-4" /> Password
        </button>
        <button type="button" onClick={() => setMode('otp')} className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${mode === 'otp' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
          <Smartphone className="h-4 w-4" /> Patient OTP
        </button>
      </div>
      {mode === 'password' ? (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email or login ID" hint="Hospitals can use their Hospital ID or license number; labs their Lab ID or license number.">
            <input type="text" className="input" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com or HSP-XXXXXX" />
          </Field>
          <Field label="Password"><input type="password" className="input" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></Field>
          <button className="btn-primary w-full py-2.5" disabled={busy}><LogIn className="h-4 w-4" /> {busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Mobile number" hint="Patients can sign in with an OTP — no password needed.">
            <div className="flex gap-2">
              <input type="tel" className="input" required autoFocus value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" />
              <button type="button" className="btn-secondary shrink-0" onClick={sendOtp} disabled={sending}>{sending ? 'Sending…' : otp ? 'Resend' : 'Send OTP'}</button>
            </div>
          </Field>
          <Field label="OTP code"><input className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} placeholder="••••••" /></Field>
          {otp?.demo_code && (
            <div className="rounded-xl border border-dashed border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-800">
              Demo OTP: <b className="text-lg tracking-[0.3em]">{otp.demo_code}</b>
              <p className="mt-1 text-xs text-sky-700">No SMS gateway is connected in this demo, so the code is shown here.</p>
            </div>
          )}
          <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Signing in…' : 'Verify and sign in'}</button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-slate-600">New to MedNexus? <Link to="/register" className="font-semibold text-sky-700 hover:underline">Create an account</Link></p>
      <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <p className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">Demo accounts — click to fill</p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map((d, i) => (
            <button key={d.label} type="button" onClick={() => { setMode('password'); setForm({ ...form, email: d.email, password: d.password }); }} className={`flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 ${i === DEMO.length - 1 && DEMO.length % 2 ? 'col-span-2' : ''}`}>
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
      <div className="flex flex-1 justify-center overflow-y-auto bg-slate-50 px-5 py-10">
        <div className={`${wide ? 'max-w-2xl' : 'max-w-md'} my-auto w-full`}>
          <div className="mb-8 lg:hidden"><Logo /></div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 mb-7 text-slate-500">{subtitle}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
