import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  QrCode, ShieldCheck, Brain, Building2, HeartPulse, UserRound, ArrowRight,
  FlaskConical, LogIn, Menu, X, Stethoscope, FileText, Lock, Siren, Activity,
  ClipboardList, Sparkles, CalendarClock,
} from 'lucide-react';
import Logo from '../components/Logo';
import { Modal } from '../components/ui';
import { useFetch } from '../lib/utils';

const ROLE_CARDS = [
  {
    id: 'patient', icon: UserRound, title: 'For Patients', image: '/images/role-patient.jpg',
    desc: 'Carry one secure health card that connects your records from every hospital and lab.',
    points: ['QR digital health card', 'Upload reports in one place', 'You control who sees your record'],
    registerLabel: 'Register as Patient', loginLabel: 'Patient login',
  },
  {
    id: 'hospital', icon: Building2, title: 'For Hospitals', image: '/images/role-hospital.jpg',
    desc: 'Register patients, verify doctors and coordinate care from a single admin workspace.',
    points: ['Front-desk scan & assign', 'Doctor dashboard workspace', 'Hospital-wide audit trail'],
    registerLabel: 'Register as Hospital', loginLabel: 'Hospital login',
  },
  {
    id: 'lab', icon: FlaskConical, title: 'For Labs', image: '/images/role-lab.jpg',
    desc: 'Receive test requests, upload encrypted reports and manage them from one dashboard.',
    points: ['Doctor test requests', 'Structured lab results', 'Edit or update reports anytime'],
    registerLabel: 'Register as Lab', loginLabel: 'Lab login',
  },
];

const SERVICES = [
  {
    icon: QrCode, title: 'Digital Health Card',
    text: 'A photo ID, checksum-verified Health ID and QR card that opens a controlled access workflow — never raw data.',
    tag: 'For every patient',
  },
  {
    icon: Building2, title: 'Connected Hospital Records',
    text: 'One longitudinal record across every participating hospital and lab, with provenance showing who added what and where.',
    tag: 'Cross-hospital care',
  },
  {
    icon: Brain, title: 'AI Clinical Summaries',
    text: 'Concise history summaries, risk scoring, abnormal-lab detection and a clinical copilot that answers questions about the record.',
    tag: 'Smarter decisions',
  },
];

const CAPABILITIES = [
  { icon: ShieldCheck, title: 'Consent-first sharing', text: 'Patients approve every doctor request in-app or with a one-time code.' },
  { icon: Siren, title: 'Emergency break-glass', text: 'Audited emergency access keeps critical history available when seconds matter.' },
  { icon: FileText, title: 'Encrypted documents', text: 'Prescriptions, scans and lab reports are AES-256 encrypted with SHA-256 integrity checks.' },
  { icon: ClipboardList, title: 'Lab test workflow', text: 'Doctors order tests, labs receive requests and results land straight on the patient record.' },
  { icon: CalendarClock, title: 'Appointments & visits', text: 'Booking requests, consultation history and visit trends in one timeline.' },
  { icon: Lock, title: 'Tamper-evident ledger', text: 'Every access and update is hash-chained, so nothing can be quietly edited or deleted.' },
];

const ARTICLES = [
  {
    id: 'heart', image: '/images/article-heart.jpg', category: 'Heart health', readTime: '3 min read',
    title: 'Small daily habits that support a healthier heart',
    excerpt: 'Simple movement, balanced meals and regular check-ups go a long way in keeping your blood pressure and cholesterol in range.',
    body: [
      'Heart health is built from everyday choices rather than occasional grand gestures. A brisk 20–30 minute walk most days, taking the stairs when you can, and limiting ultra-processed snacks all help keep blood pressure and cholesterol in a healthier range.',
      'Regular check-ups matter just as much. Blood pressure, blood sugar and lipid values often change quietly without symptoms, so periodic screening helps you and your doctor spot trends early.',
      'If you already manage a condition such as hypertension or diabetes, keep your medication list up to date and share it with every doctor you visit. A connected health record makes that handover easier — and in an emergency, accurate information saves time.',
      'This article is general wellness information and does not replace advice from your treating doctor.',
    ],
  },
  {
    id: 'nutrition', image: '/images/article-nutrition.jpg', category: 'Nutrition', readTime: '4 min read',
    title: 'Building a balanced plate without complicated diets',
    excerpt: 'Half vegetables and fruit, a quarter whole grains, a quarter protein — a flexible template that fits Indian kitchens.',
    body: [
      'A balanced plate does not need imported ingredients or strict rules. Start with roughly half the plate as vegetables and fruit, a quarter as whole grains such as dalia, brown rice or whole-wheat roti, and a quarter as protein like dal, beans, eggs, fish or paneer.',
      'Watch the hidden additions: cooking oil, sugar in beverages and heavy sauces can add more than the base meal. Small adjustments — one less spoon of oil, water instead of sweetened drinks, a fruit in place of a packaged snack — add up over weeks.',
      'People with diabetes, kidney conditions or other chronic illnesses need individual advice, because the right balance differs by condition. Ask your doctor or dietitian to personalise this template for you.',
      'This article is general wellness information and does not replace advice from your treating doctor.',
    ],
  },
  {
    id: 'report', image: '/images/article-report.jpg', category: 'Health records', readTime: '3 min read',
    title: 'Why keeping every lab report together matters',
    excerpt: 'A single trend across years tells a doctor far more than one isolated test — here is how to stay organised.',
    body: [
      'Lab values are easiest to interpret as a trend. A haemoglobin or HbA1c reading that looks borderline today may be completely normal for you — or may be the early sign of a change that a previous report would reveal.',
      'Keep the original report, not just a photo of one page. Dates, reference ranges and the lab that performed the test all help your doctor compare accurately. When you switch hospitals or consult a specialist, bring the complete set.',
      'With a digital health record, every uploaded report is stored against your Health ID. Consent controls let you decide which treating doctor can view your history, and you can see who accessed it.',
      'This article is general wellness information and does not replace advice from your treating doctor.',
    ],
  },
];

export default function Landing() {
  const { data: stats } = useFetch('/public/stats');
  const [menuOpen, setMenuOpen] = useState(false);
  const [article, setArticle] = useState(null);

  return (
    <div id="home" className="min-h-screen scroll-mt-20 bg-white">
      <header className="sticky top-0 z-40 border-b border-blue-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" aria-label="MedNexus home"><Logo /></Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 lg:flex">
            <a href="#home" className="font-semibold text-blue-600">Home</a>
            <a href="#roles" className="transition hover:text-blue-700">Get started</a>
            <a href="#services" className="transition hover:text-blue-700">Services</a>
            <a href="#insights" className="transition hover:text-blue-700">Health insights</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn-secondary btn-sm border-blue-200 text-blue-700 hover:bg-blue-50 sm:px-4 sm:py-2 sm:text-sm">
              <LogIn className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> Login
            </Link>
            <Link to="/register" className="btn-primary btn-sm sm:px-4 sm:py-2 sm:text-sm">Sign up</Link>
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle navigation"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="border-t border-blue-100 bg-white px-4 py-3 lg:hidden">
            <nav className="grid gap-1 text-sm font-medium text-slate-700">
              {[['#home', 'Home'], ['#roles', 'Get started'], ['#services', 'Services'], ['#insights', 'Health insights']].map(([href, label]) => (
                <a key={href} href={href} onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 hover:bg-blue-50 hover:text-blue-700">{label}</a>
              ))}
            </nav>
          </div>
        )}
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 via-white to-white">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-[600px] w-[900px] -translate-x-1/2 rounded-full bg-blue-200/40 blur-3xl" />
        <div className="pointer-events-none absolute top-1/3 -right-32 h-80 w-80 rounded-full bg-blue-300/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-10 lg:py-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
              <ShieldCheck className="h-3.5 w-3.5" /> AI-powered cross-hospital health records
            </span>
            <h1 className="mt-5 text-4xl leading-[1.12] font-extrabold tracking-tight text-slate-900 sm:text-5xl xl:text-6xl">
              Trusted Healthcare for <span className="text-blue-600">Every Stage of Life</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              MedNexus connects patients, doctors, hospitals and labs through a secure QR health card, consent-based record sharing and AI summaries — so no report is ever lost and every doctor sees the full picture.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className="btn-primary px-5 py-3 text-base">
                Create your free account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/login" className="btn-secondary px-5 py-3 text-base">
                <LogIn className="h-4 w-4" /> Login
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-blue-600" /> Consent-based sharing</span>
              <span className="flex items-center gap-1.5"><Lock className="h-4 w-4 text-blue-600" /> AES-256 encrypted</span>
              <span className="flex items-center gap-1.5"><Activity className="h-4 w-4 text-blue-600" /> Works across hospitals &amp; labs</span>
            </div>
          </div>
          <HeroVisual />
        </div>
      </section>

      <section id="roles" className="scroll-mt-24 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold tracking-wider text-blue-600 uppercase">Get started</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Care made simple for every role</h2>
            <p className="mt-4 text-slate-600">Choose how you want to use MedNexus — register in minutes or sign in to your existing account.</p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {ROLE_CARDS.map((r) => (
              <div key={r.id} className="group flex flex-col overflow-hidden rounded-3xl border-2 border-blue-100 bg-white shadow-lg shadow-blue-100/60 transition duration-300 hover:-translate-y-1.5 hover:border-blue-300 hover:shadow-xl hover:shadow-blue-100">
                <div className="relative h-48 overflow-hidden bg-blue-100">
                  <img src={r.image} alt={r.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-blue-400/25 via-transparent to-transparent" />
                  <span className="absolute top-4 left-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-lg">
                    <r.icon className="h-5 w-5" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-xl font-extrabold text-slate-900">{r.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.desc}</p>
                  <ul className="mt-4 flex-1 space-y-1.5 text-sm text-slate-700">
                    {r.points.map((p) => (
                      <li key={p} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" /> {p}
                      </li>
                    ))}
                  </ul>
                  <Link to={`/register?tab=${r.id}`} className="btn-primary mt-6 w-full">
                    {r.registerLabel} <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to={`/login?role=${r.id}`} className="mt-3 flex items-center justify-center gap-1.5 text-sm font-semibold text-blue-700 transition hover:text-blue-800 hover:underline">
                    <LogIn className="h-3.5 w-3.5" /> {r.loginLabel}
                  </Link>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">
            Are you a doctor? Doctors added by a hospital sign in from the <Link to="/login?role=hospital" className="font-semibold text-blue-700 hover:underline">Hospital login</Link>.
          </p>
        </div>
      </section>

      <section id="services" className="scroll-mt-24 border-y border-blue-100 bg-blue-50/50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-bold tracking-wider text-blue-600 uppercase">Our services</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Comprehensive digital care, all in one place</h2>
            <p className="mt-4 text-slate-600">Security, consent and interoperability are designed in from the start — not bolted on.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {SERVICES.map((s) => (
              <div key={s.title} className="group rounded-3xl border border-blue-100 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-blue-300 hover:shadow-xl hover:shadow-blue-100">
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md shadow-blue-600/20">
                    <s.icon className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">{s.tag}</span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((c) => (
              <div key={c.title} className="flex gap-3 rounded-2xl border border-blue-100/80 bg-white p-4 transition hover:border-blue-200 hover:shadow-md hover:shadow-blue-50">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <c.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-bold text-slate-900">{c.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{c.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="insights" className="scroll-mt-24 bg-blue-50 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold tracking-wider text-blue-600 uppercase"><Sparkles className="h-4 w-4" /> Health Insights</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Discover the Newest Wellness Articles</h2>
            <p className="mt-4 text-slate-600">Practical, jargon-free guidance on everyday health, nutrition and keeping your medical records organised.</p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {ARTICLES.map((a) => (
              <article key={a.id} className="group flex flex-col overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-100/70">
                <div className="relative h-44 overflow-hidden">
                  <img src={a.image} alt={a.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                  <span className="absolute top-3 left-3 rounded-full bg-blue-600 px-3 py-1 text-[11px] font-bold text-white">{a.category}</span>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <p className="text-xs font-medium text-blue-600">{a.readTime}</p>
                  <h3 className="mt-2 text-lg leading-snug font-bold text-slate-900">{a.title}</h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{a.excerpt}</p>
                  <button
                    type="button"
                    onClick={() => setArticle(a)}
                    className="mt-4 inline-flex items-center gap-1.5 self-start text-sm font-semibold text-blue-700 transition hover:text-blue-800"
                  >
                    Read article <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="stats" className="border-b border-blue-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <p className="text-center text-sm font-bold tracking-wider text-blue-600 uppercase">MedNexus in numbers</p>
          <div className="mx-auto mt-7 grid max-w-4xl grid-cols-2 gap-6 sm:grid-cols-4">
            {[['Hospitals', stats?.hospitals], ['Doctors', stats?.doctors], ['Patients', stats?.patients], ['Records', stats?.records]].map(([l, v]) => (
              <div key={l} className="rounded-2xl bg-blue-50/60 px-4 py-5 text-center">
                <p className="text-4xl font-extrabold tracking-tight text-blue-700">{v ?? '–'}</p>
                <p className="mt-1 text-sm font-medium text-slate-600">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="bg-blue-50 text-slate-600">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <Logo />
              <p className="mt-4 max-w-sm text-sm leading-relaxed">
                A connected health record network built around the patient — one secure QR health card that works across every participating hospital and lab.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {['Consent-based sharing', 'AES-256 encrypted', 'Audit trail'].map((t) => (
                  <span key={t} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 ring-1 ring-blue-100">
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-600" /> {t}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-slate-900 uppercase">Quick links</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><a href="#home" className="hover:text-blue-700">Home</a></li>
                <li><a href="#services" className="hover:text-blue-700">Services</a></li>
                <li><a href="#insights" className="hover:text-blue-700">Health insights</a></li>
                <li><Link to="/login" className="hover:text-blue-700">Login</Link></li>
                <li><Link to="/register" className="hover:text-blue-700">Sign up</Link></li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-widest text-slate-900 uppercase">Get started</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/register?tab=patient" className="hover:text-blue-700">Register as Patient</Link></li>
                <li><Link to="/register?tab=hospital" className="hover:text-blue-700">Register as Hospital</Link></li>
                <li><Link to="/register?tab=lab" className="hover:text-blue-700">Register as Lab</Link></li>
                <li><Link to="/login?role=hospital" className="hover:text-blue-700">Hospital &amp; doctor login</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-blue-100 pt-6 text-xs text-slate-500 sm:flex-row">
            <p>© {new Date().getFullYear()} MedNexus Health Network. All rights reserved.</p>
            <p>MedNexus supports clinical review and does not replace professional medical judgment.</p>
          </div>
        </div>
      </footer>

      <Modal open={!!article} onClose={() => setArticle(null)} title={article?.title}>
        {article && (
          <div className="space-y-4">
            <img src={article.image} alt={article.title} className="h-48 w-full rounded-xl object-cover" />
            <p className="text-xs font-semibold text-blue-600 uppercase">{article.category} · {article.readTime}</p>
            {article.body.map((p, i) => <p key={i} className="text-sm leading-relaxed text-slate-700">{p}</p>)}
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Link to="/register" className="btn-primary btn-sm">Create your health record</Link>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setArticle(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[520px] px-3 pb-10 sm:px-6 lg:pb-6">
      <div className="relative overflow-hidden rounded-[2rem] bg-blue-100 shadow-2xl shadow-blue-200/70 ring-1 ring-blue-200">
        <img
          src="/images/hero-doctor.jpg"
          alt="Doctor reviewing a patient's digital health record"
          className="h-[420px] w-full object-cover object-top transition duration-700 hover:scale-[1.03] sm:h-[540px]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-blue-400/25 via-transparent to-transparent" />
        <div className="absolute right-4 bottom-4 left-4 rounded-2xl bg-white/95 p-4 shadow-lg backdrop-blur sm:hidden">
          <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><HeartPulse className="h-4 w-4 text-blue-600" /> Rahul Sharma</p>
          <p className="mt-0.5 font-mono text-xs text-blue-700">MNX-5413-1236-1176 · B+ · Male</p>
        </div>
      </div>

      <div className="animate-float-soft absolute -top-4 -left-2 hidden w-56 rounded-2xl border border-blue-100 bg-white p-4 shadow-xl sm:block lg:-left-6">
        <div className="flex items-center justify-between">
          <p className="text-xs font-extrabold tracking-wide text-blue-700">MedNexus Health Card</p>
          <QrCode className="h-5 w-5 text-blue-600" />
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700">RS</span>
          <div>
            <p className="text-sm font-bold text-slate-900">Rahul Sharma</p>
            <p className="font-mono text-[10px] text-slate-500">MNX-5413-1236-1176</p>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] font-semibold text-slate-600">
          <span>B+ · Male</span>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">Active</span>
        </div>
      </div>

      <div className="animate-float absolute -right-1 bottom-24 flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 shadow-xl sm:-right-3 lg:-right-5">
        <span className="animate-pulse-ring flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-white">
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="text-xs">
          <p className="font-bold text-slate-900">Consent approved</p>
          <p className="text-slate-500">Dr. Patil can view records</p>
        </div>
      </div>

      <div className="animate-float-delay absolute -bottom-2 left-2 hidden items-center gap-2 rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 shadow-xl sm:flex lg:left-0">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Stethoscope className="h-4 w-4" />
        </span>
        <div className="text-xs">
          <p className="font-bold text-slate-900">AI summary ready</p>
          <p className="text-slate-500">3 hospitals · 12 records</p>
        </div>
      </div>
    </div>
  );
}
