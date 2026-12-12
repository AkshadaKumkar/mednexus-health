import { Link } from 'react-router-dom';
import {
  QrCode, ShieldCheck, Brain, Building2, FileLock2, Siren, ScrollText, HeartPulse, Stethoscope, UserRound, ArrowRight,
  CheckCircle2, Network, Bell, FileJson, Pill, Star,
} from 'lucide-react';
import Logo from '../components/Logo';
import { useFetch } from '../lib/utils';
import { useAuth, HOME } from '../lib/auth';

const FEATURES = [
  { icon: QrCode, title: 'QR Digital Health Card', text: 'Every patient gets a photo ID, checksum-verified Health ID and a QR card that resolves to a controlled access workflow — never raw data.' },
  { icon: Building2, title: 'Cross-Hospital Records', text: 'One longitudinal record across every participating hospital, with provenance showing who added what, where.' },
  { icon: Brain, title: 'AI Clinical Summaries', text: 'Concise history summaries, risk scoring, abnormal-lab and repeated-test detection, plus a clinical copilot that answers questions about the record.' },
  { icon: Stethoscope, title: 'AI Doctor Recommendation', text: 'Describe symptoms and get the right specialty, ranked by verified patient ratings and experience across the network.' },
  { icon: Star, title: 'Verified Doctor Reviews', text: 'Only patients with a completed visit can rate a doctor, so every star reflects a real consultation.' },
  { icon: ShieldCheck, title: 'Patient-Controlled Consent', text: 'Doctors request access; patients approve, set duration, or revoke at any time. In-clinic share codes for instant consent.' },
  { icon: Siren, title: 'Emergency Break-Glass', text: 'Time-boxed emergency access with mandatory justification, patient alerts and admin review — plus an opt-in first-responder card.' },
  { icon: Pill, title: 'Prescription Safety', text: 'Real-time allergy cross-reactivity, drug–drug interaction, kidney and pregnancy checks before a prescription is saved.' },
  { icon: ScrollText, title: 'Tamper-Evident Audit Ledger', text: 'Every view and change is written to a SHA-256 hash-chained ledger that can be verified for integrity at any time.' },
  { icon: FileLock2, title: 'Encrypted Documents', text: 'Reports and scans are encrypted with AES-256-GCM at rest and integrity-checked on every download.' },
  { icon: FileJson, title: 'HL7 FHIR R4 Export', text: 'Export a complete patient record as a standards-compliant FHIR Bundle for interoperability with other systems.' },
];

const ROLES = [
  { icon: UserRound, title: 'Patients', points: ['Own your complete health history', 'Approve or revoke doctor access', 'See exactly who viewed your record', 'Book appointments & AI health assistant'] },
  { icon: Stethoscope, title: 'Doctors', points: ['Scan a QR card to find patients', 'AI summary before every consult', 'Record visits & e-prescriptions', 'Drug safety alerts in real time'] },
  { icon: Building2, title: 'Hospitals', points: ['Onboard & verify doctors', 'Walk-in patient registration', 'Appointment desk management', 'Analytics and audit trail'] },
];

export default function Landing() {
  const { data: stats } = useFetch('/public/stats');
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5">
          <Logo />
          <nav className="hidden gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#how" className="hover:text-slate-900">How it works</a>
            <a href="#roles" className="hover:text-slate-900">For you</a>
          </nav>
          <div className="flex gap-2">
            {user ? (
              <Link to={HOME[user.role]} className="btn-primary">Open dashboard <ArrowRight className="h-4 w-4" /></Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">Sign in</Link>
                <Link to="/register" className="btn-primary">Get your Health ID</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-sky-50 via-white to-white">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-gradient-to-r from-sky-200/50 to-teal-200/50 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 lg:grid-cols-2 lg:py-28">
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
              MedNexus connects patients, doctors and hospitals through a secure QR health card, consent-based record sharing and AI summaries — so no report is ever lost and every doctor sees the full picture.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/register" className="btn-primary px-6 py-3 text-base">Register as patient <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/register?tab=hospital" className="btn-secondary px-6 py-3 text-base">Onboard a hospital</Link>
            </div>
            <div className="mt-10 grid max-w-lg grid-cols-4 gap-4">
              {[['Hospitals', stats?.hospitals], ['Doctors', stats?.doctors], ['Patients', stats?.patients], ['Records', stats?.records]].map(([l, v]) => (
                <div key={l}>
                  <p className="text-2xl font-extrabold text-slate-900">{v ?? '–'}</p>
                  <p className="text-xs font-medium text-slate-500">{l}</p>
                </div>
              ))}
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-bold tracking-wider text-sky-600 uppercase">Platform</p>
          <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Built for real clinical workflows</h2>
          <p className="mt-4 text-slate-600">Security, consent and interoperability are designed in from the start — not bolted on.</p>
        </div>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-sky-200 hover:shadow-xl hover:shadow-sky-100">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-teal-500 text-white shadow"><f.icon className="h-5 w-5" /></div>
              <h3 className="mt-4 font-bold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="bg-slate-900 py-20 text-white">
        <div className="mx-auto max-w-7xl px-5">
          <h2 className="text-center text-3xl font-extrabold sm:text-4xl">How MedNexus works</h2>
          <div className="mt-14 grid gap-8 md:grid-cols-4">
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

      <section id="roles" className="mx-auto max-w-7xl px-5 py-20">
        <div className="grid gap-6 md:grid-cols-3">
          {ROLES.map((r) => (
            <div key={r.title} className="rounded-2xl border border-slate-200 p-7">
              <r.icon className="h-8 w-8 text-sky-600" />
              <h3 className="mt-4 text-xl font-bold text-slate-900">For {r.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {r.points.map((p) => <li key={p} className="flex gap-2 text-sm text-slate-600"><CheckCircle2 className="h-4 w-4 shrink-0 text-teal-500" />{p}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-16 overflow-hidden rounded-3xl bg-gradient-to-r from-sky-600 to-teal-600 p-10 text-center text-white shadow-xl">
          <h2 className="text-3xl font-extrabold">Stop carrying files. Start carrying a QR.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sky-100">Create your free MedNexus Health ID in under a minute.</p>
          <Link to="/register" className="btn mt-7 bg-white px-6 py-3 text-base text-sky-700 hover:bg-sky-50">Create Health ID <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <footer className="border-t border-slate-100 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 text-sm text-slate-500 sm:flex-row">
          <Logo />
          <p>MedNexus supports clinical review and does not replace professional medical judgment.</p>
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
