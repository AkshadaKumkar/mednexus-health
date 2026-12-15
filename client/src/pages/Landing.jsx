import { Link } from 'react-router-dom';
import {
  QrCode, ShieldCheck, Brain, Building2, HeartPulse, UserRound, ArrowRight,
  Network, Bell, FlaskConical, LogIn,
} from 'lucide-react';
import Logo from '../components/Logo';
import { useFetch } from '../lib/utils';

const FEATURES = [
  { icon: QrCode, title: 'QR Digital Health Card', text: 'Every patient gets a photo ID, checksum-verified Health ID and a QR card that resolves to a controlled access workflow — never raw data.' },
  { icon: Building2, title: 'Cross-Hospital Records', text: 'One longitudinal record across every participating hospital, with provenance showing who added what, where.' },
  { icon: Brain, title: 'AI Clinical Summaries', text: 'Concise history summaries, risk scoring, abnormal-lab and repeated-test detection, plus a clinical copilot that answers questions about the record.' },
];

const ROLE_CARDS = [
  { id: 'patient', icon: UserRound, title: 'Patient', desc: 'Health ID, QR card & your full history', loginLabel: 'Login' },
  { id: 'hospital', icon: Building2, title: 'Hospital', desc: 'Doctors, scan & assign, patient records', loginLabel: 'Admin login' },
  { id: 'lab', icon: FlaskConical, title: 'Lab', desc: 'Test requests, reports & uploads', loginLabel: 'Login' },
];

export default function Landing() {
  const { data: stats } = useFetch('/public/stats');
  return (
    <div id="home" className="min-h-screen scroll-mt-20 bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5">
          <Link to="/" aria-label="MedNexus home"><Logo /></Link>
          <nav className="hidden gap-7 text-sm font-medium text-slate-600 lg:flex">
            <a href="#home" className="font-semibold text-sky-600">Home</a>
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#how" className="hover:text-slate-900">How it works</a>
          </nav>
          <div className="flex gap-2">
            <Link to="/login" className="btn-secondary border-sky-600 bg-sky-600 text-white hover:bg-sky-700">Login</Link>
            <Link to="/register" className="btn-primary">Sign up</Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-sky-50 via-white to-white">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-sky-200/50 to-teal-200/50 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 lg:grid-cols-2 lg:py-20">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-sky-700 shadow-sm ring-1 ring-sky-100">
              <Network className="h-3.5 w-3.5" /> AI-powered cross-hospital health records
            </span>
            <h1 className="mt-5 text-4xl leading-tight font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              One patient. <br />
              <span className="bg-gradient-to-r from-sky-600 to-teal-500 bg-clip-text text-transparent">Every hospital.</span> <br />
              Complete history.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-slate-600">
              MedNexus connects patients, doctors, hospitals and labs through a secure QR health card, consent-based record sharing and AI summaries — so no report is ever lost and every doctor sees the full picture.
            </p>

            <div className="mt-8">
              <p className="text-sm font-bold tracking-wide text-slate-700 uppercase">Register or login by role</p>
              <div className="mt-3 grid max-w-xl gap-3 sm:grid-cols-3">
                {ROLE_CARDS.map((r) => (
                  <div key={r.id} className="group flex flex-col overflow-hidden rounded-2xl border-2 border-sky-200 bg-white shadow-lg shadow-sky-100/80 ring-4 ring-sky-100/60 transition hover:-translate-y-1 hover:border-sky-400 hover:shadow-xl hover:shadow-sky-100">
                    <Link to={`/register?tab=${r.id}`} className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-teal-500 text-white shadow">
                          <r.icon className="h-4 w-4" />
                        </span>
                        <span className="font-bold text-slate-900">{r.title}</span>
                      </div>
                      <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">{r.desc}</p>
                      <span className="btn-primary mt-3 w-full px-3 py-2 text-sm">
                        Register <ArrowRight className="h-4 w-4" />
                      </span>
                    </Link>
                    <Link
                      to={`/login?role=${r.id}`}
                      className="flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 px-3 py-2 text-[11px] font-bold text-sky-700 transition hover:bg-sky-50"
                    >
                      <LogIn className="h-3.5 w-3.5 shrink-0" /> {r.loginLabel}
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold tracking-wider text-sky-600 uppercase">Platform</p>
          <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Built for real clinical workflows</h2>
          <p className="mt-4 text-slate-600">Security, consent and interoperability are designed in from the start — not bolted on.</p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-sky-200 hover:shadow-xl hover:shadow-sky-100">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-teal-500 text-white shadow"><f.icon className="h-5 w-5" /></div>
              <h3 className="mt-4 font-bold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="scroll-mt-20 bg-slate-900 py-16 text-white">
        <div className="mx-auto max-w-7xl px-5">
          <h2 className="text-center text-3xl font-extrabold sm:text-4xl">How MedNexus works</h2>
          <div className="mt-12 grid gap-8 md:grid-cols-4">
            {[
              [UserRound, 'Register', 'Patient registers online or at any hospital desk and receives a Health ID + QR card.'],
              [QrCode, 'Scan', 'At a new hospital, the doctor scans the QR card or enters the Health ID.'],
              [ShieldCheck, 'Consent', 'Patient approves the request in-app or shares a 6-digit code. Emergencies use audited break-glass.'],
              [Brain, 'Treat', 'Doctor reviews the AI summary and full history, records the visit, and the record grows for the next doctor.'],
            ].map(([Icon, t, d], i) => (
              <div key={t} className="relative">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20"><Icon className="h-6 w-6 text-teal-300" /></div>
                <p className="mt-4 text-xs font-bold tracking-widest text-teal-300">STEP {i + 1}</p>
                <h3 className="mt-1 text-lg font-bold">{t}</h3>
                <p className="mt-2 text-sm text-slate-300">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="stats" className="border-b border-slate-100 bg-white">
        <div className="mx-auto max-w-7xl px-5 py-12">
          <p className="text-center text-sm font-bold tracking-wider text-sky-600 uppercase">MedNexus in numbers</p>
          <div className="mx-auto mt-7 grid max-w-4xl grid-cols-2 gap-6 sm:grid-cols-4">
            {[['Hospitals', stats?.hospitals], ['Doctors', stats?.doctors], ['Patients', stats?.patients], ['Records', stats?.records]].map(([l, v]) => (
              <div key={l} className="text-center">
                <p className="text-4xl font-extrabold tracking-tight text-slate-900">{v ?? '–'}</p>
                <p className="mt-1 text-sm font-medium text-slate-500">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-slate-950 text-slate-400">
        <div className="mx-auto max-w-7xl px-5 py-12">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <Logo light />
              <p className="mt-4 max-w-sm text-sm leading-relaxed">
                A connected health record network built around the patient — one secure QR health card that works across every participating hospital and lab.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Consent-based sharing', 'AES-256 encrypted', 'Audit trail'].map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1 text-xs font-medium text-slate-300 ring-1 ring-white/10">
                    <ShieldCheck className="h-3.5 w-3.5 text-teal-400" /> {t}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-white uppercase">Quick links</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><a href="#home" className="hover:text-white">Home</a></li>
                <li><a href="#features" className="hover:text-white">Features</a></li>
                <li><a href="#how" className="hover:text-white">How it works</a></li>
                <li><Link to="/login" className="hover:text-white">Login</Link></li>
                <li><Link to="/register" className="hover:text-white">Sign up</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-white uppercase">Get started</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/register?tab=patient" className="hover:text-white">Register as Patient</Link></li>
                <li><Link to="/register?tab=hospital" className="hover:text-white">Register as Hospital</Link></li>
                <li><Link to="/register?tab=lab" className="hover:text-white">Register as Lab</Link></li>
                <li><Link to="/login?role=hospital" className="hover:text-white">Hospital admin login</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} MedNexus Health Network. All rights reserved.</p>
            <p>MedNexus supports clinical review and does not replace professional medical judgment.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="rotate-[-4deg] rounded-3xl bg-gradient-to-br from-sky-700 to-teal-700 p-6 text-white shadow-2xl shadow-sky-900/30">
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold">MedNexus</p>
          <ShieldCheck className="h-6 w-6 text-white/70" />
        </div>
        <p className="text-[10px] tracking-[0.25em] text-white/70">DIGITAL HEALTH CARD</p>
        <div className="mt-10 flex items-end justify-between">
          <div>
            <p className="text-xl font-bold">Rahul Sharma</p>
            <p className="font-mono text-teal-100">MNX-5413-1236-1176</p>
            <p className="mt-1 text-xs text-white/80">B+ · Male · 1967</p>
          </div>
          <div className="rounded-xl bg-white p-2"><QrCode className="h-16 w-16 text-slate-900" /></div>
        </div>
      </div>
      <div className="absolute -right-4 -bottom-16 w-72 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl sm:-right-10">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900"><Brain className="h-4 w-4 text-violet-600" /> AI Summary</div>
        <p className="mt-2 text-xs leading-relaxed text-slate-600">59-year-old male with T2DM and hypertension. HbA1c 7.1%, LDL above target. <b className="text-rose-600">Severe penicillin allergy.</b></p>
        <div className="mt-3 flex gap-1.5">
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">High risk</span>
          <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">3 hospitals</span>
        </div>
      </div>
      <div className="absolute -top-6 -left-6 flex items-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-lg">
        <Bell className="h-4 w-4 text-amber-500" />
        <span className="text-xs font-semibold text-slate-700">Dr. Patil requested access</span>
      </div>
      <div className="absolute top-1/2 -left-10 hidden items-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-2 shadow-lg sm:flex">
        <HeartPulse className="h-4 w-4 text-rose-500" />
        <span className="text-xs font-semibold text-slate-700">BP 148/92</span>
      </div>
    </div>
  );
}
