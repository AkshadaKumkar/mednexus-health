import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LogIn, UserRound, Building2, FlaskConical, ShieldCheck, Smartphone, KeyRound, ArrowLeft, ArrowRight, Stethoscope } from 'lucide-react';
import Logo from '../components/Logo';
import { useAuth, HOME } from '../lib/auth';
import { api } from '../lib/api';
import { Field } from '../components/ui';

const DEMO = [
  { label: 'Patient', icon: UserRound, email: 'rahul@mednexus.health', password: 'Patient@123' },
  { label: 'Hospital', icon: Building2, email: 'admin@lifeline.in', password: 'Hospital@123' },
  { label: 'Lab', icon: FlaskConical, email: 'lab@primedx.in', password: 'Lab@123' },
  { label: 'Network Admin', icon: ShieldCheck, email: 'admin@mednexus.health', password: 'Admin@123' },
];

const ROLE_LOGIN = {
  patient: { title: 'Patient login', sub: 'Sign in to see your health card, basic details and upload documents.' },
  hospital: { title: 'Hospital login', sub: 'Sign in with your hospital administrator account — doctors added by the hospital also sign in here.' },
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
    <AuthShell authPage="login" title={roleCtx?.title || 'Welcome back'} subtitle={roleCtx?.sub || 'Sign in to your MedNexus account'}>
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
      <div className="mt-5 flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800">
        <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <span>Doctors sign in here using the email and password created for them by their hospital.</span>
      </div>
      <p className="mt-5 text-center text-sm text-slate-600">New to MedNexus? <Link to="/register" className="font-semibold text-blue-700 hover:underline">Create an account</Link></p>
      <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <p className="mb-3 text-xs font-bold tracking-wide text-slate-500 uppercase">Demo accounts — click to fill</p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map((d) => (
            <button key={d.label} type="button" onClick={() => { setMode('password'); setForm({ ...form, email: d.email, password: d.password }); }} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:bg-sky-50">
              <d.icon className="h-4 w-4 text-blue-600" /> {d.label}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}

export function AuthShell({ title, subtitle, children, wide, authPage = 'login' }) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-blue-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <Link to="/" className="font-semibold text-blue-600">Home</Link>
            <a href="/#services" className="transition hover:text-blue-700">Services</a>
            <a href="/#insights" className="transition hover:text-blue-700">Health insights</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/" className="btn-ghost btn-sm hidden sm:inline-flex">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>
            <Link to={authPage === 'register' ? '/login' : '/register'} className="btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">
              {authPage === 'register' ? 'Login' : 'Sign up'} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="relative hidden w-[42%] flex-col justify-between overflow-hidden bg-gradient-to-br from-sky-100 via-blue-50 to-blue-100 p-10 text-slate-800 lg:flex xl:p-12">
          <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-blue-200/60 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-sky-200/60 blur-3xl" />
          <div className="relative"><Logo /></div>
          <div className="relative">
            <img
              src="/images/hero-doctor.jpg"
              alt="Doctor using MedNexus health records"
              className="mb-8 h-60 w-full max-w-md rounded-2xl object-cover object-top shadow-2xl shadow-blue-200/70 ring-1 ring-blue-100 xl:h-72"
            />
            <h2 className="text-3xl leading-tight font-extrabold text-slate-900 xl:text-4xl">Your health history,<br />connected and protected.</h2>
            <p className="mt-4 max-w-md text-slate-600">One secure health record across every hospital and lab.</p>
          </div>
          <p className="relative text-xs text-slate-500">© {new Date().getFullYear()} MedNexus Health Network</p>
        </aside>

        <div className="flex flex-1 justify-center overflow-y-auto px-5 py-10 sm:px-8">
          <div className={`${wide ? 'max-w-2xl' : 'max-w-md'} my-auto w-full`}>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1 mb-7 text-slate-500">{subtitle}</p>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
