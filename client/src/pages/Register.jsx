import { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserRound, Stethoscope, Building2, FlaskConical, CheckCircle2, Camera, Trash2, Upload, FileCheck2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/utils';
import { toSquareJpeg, fileToDataUrl } from '../lib/image';
import { Field, Tabs, Alert } from '../components/ui';
import { AuthShell } from './Login';

const BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const HOSPITAL_SERVICES = ['Emergency', 'ICU', 'Lab', 'X-Ray', 'Pharmacy', 'Operation Theatre', 'Maternity', 'Ambulance'];
const LAB_SERVICES = ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'];

const TABS = [
  { id: 'patient', label: 'Patient', icon: UserRound },
  { id: 'doctor', label: 'Doctor', icon: Stethoscope },
  { id: 'hospital', label: 'Hospital', icon: Building2 },
  { id: 'lab', label: 'Lab', icon: FlaskConical },
];

export default function Register() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'patient';
  const setTab = (id) => setParams({ tab: id }, { replace: true });
  const [done, setDone] = useState(null);
  return (
    <AuthShell wide title="Create your account" subtitle="Join the MedNexus connected-care network">
      {done ? (
        <div className="card p-8 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-teal-500" />
          <h2 className="mt-4 text-xl font-bold text-slate-900">Registration submitted</h2>
          <p className="mt-2 text-slate-600">{done}</p>
          <Link to="/login" className="btn-primary mt-6">Go to sign in</Link>
        </div>
      ) : (
        <>
          <Tabs value={tab} onChange={setTab} tabs={TABS} />
          <div className="mt-6">
            {tab === 'patient' && <PatientForm />}
            {tab === 'doctor' && <DoctorForm onDone={setDone} />}
            {tab === 'hospital' && <HospitalForm onDone={setDone} />}
            {tab === 'lab' && <LabForm onDone={setDone} />}
          </div>
          <p className="mt-6 text-center text-sm text-slate-600">Already registered? <Link to="/login" className="font-semibold text-sky-700 hover:underline">Sign in</Link></p>
        </>
      )}
    </AuthShell>
  );
}

const useForm = (init) => {
  const [v, setV] = useState(init);
  const bind = (k, extra = {}) => ({ value: v[k] ?? '', onChange: (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }), className: 'input', ...extra });
  return [v, bind, setV];
};

function Account({ bind }) {
  return (
    <>
      <Field label="Full name"><input required {...bind('name')} /></Field>
      <Field label="Mobile"><input required {...bind('phone')} placeholder="+91 98xxxxxxxx" /></Field>
      <Field label="Email"><input type="email" required {...bind('email')} /></Field>
      <Field label="Password" hint="Min 8 characters with a letter and a number"><input type="password" required minLength={8} {...bind('password')} /></Field>
    </>
  );
}

function Services({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((s) => {
        const on = value.includes(s);
        return (
          <button key={s} type="button" onClick={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? 'border-teal-500 bg-teal-50 text-teal-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
            {s}
          </button>
        );
      })}
    </div>
  );
}

function DocUpload({ label, value, onChange }) {
  const ref = useRef(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!(file.type === 'application/pdf' || file.type.startsWith('image/'))) return toast.error('Upload a PDF or image of the license');
    try {
      const dataUrl = await fileToDataUrl(file);
      onChange({ dataUrl, name: file.name });
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <div>
      <span className="label">{label}</span>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary btn-sm" onClick={() => ref.current?.click()}>
          <Upload className="h-4 w-4" /> {value ? 'Replace file' : 'Upload license'}
        </button>
        {value && (
          <>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700"><FileCheck2 className="h-4 w-4" /> {value.name}</span>
            <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => onChange(null)}><Trash2 className="h-4 w-4" /> Remove</button>
          </>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">PDF or image, up to 2.5 MB. Stored encrypted and reviewed by the network administrator.</p>
      <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={pick} />
    </div>
  );
}

function PatientForm() {
  const [v, bind, setV] = useForm({ gender: 'Male', blood_group: '' });
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [otp, setOtp] = useState(null);
  const fileRef = useRef(null);
  const { loginWithToken } = useAuth();
  const nav = useNavigate();

  const sendOtp = async () => {
    if (String(v.phone || '').replace(/\D/g, '').length < 10) return toast.error('Enter a valid 10-digit mobile number first');
    setSending(true);
    try {
      const r = await api.post('/auth/otp/send', { phone: v.phone, purpose: 'register' });
      setOtp(r);
      toast.success('OTP sent — valid for 5 minutes');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const photo = await toSquareJpeg(file);
      setV((prev) => ({ ...prev, photo }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/auth/register/patient', v);
      await loginWithToken(r.token);
      toast.success(`Health ID ${r.healthId} created!`);
      nav('/patient/card');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
        {v.photo ? (
          <img src={v.photo} alt="Patient" className="h-16 w-16 rounded-full object-cover ring-4 ring-sky-100" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 text-slate-400"><UserRound className="h-8 w-8" /></div>
        )}
        <div>
          <p className="text-sm font-semibold text-slate-900">Patient photo</p>
          <p className="text-xs text-slate-500">Printed on your health card and shown to hospital staff after a card scan.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => fileRef.current?.click()}><Camera className="h-4 w-4" /> {v.photo ? 'Change' : 'Add photo'}</button>
            {v.photo && <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => setV({ ...v, photo: '' })}><Trash2 className="h-4 w-4" /> Remove</button>}
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickPhoto} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2"><Account bind={bind} /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date of birth"><input type="date" required max={new Date().toISOString().slice(0, 10)} {...bind('dob')} /></Field>
        <Field label="Gender"><select {...bind('gender')}><option>Male</option><option>Female</option><option>Other</option></select></Field>
        <Field label="Blood group"><select {...bind('blood_group')}>{BLOOD.map((b) => <option key={b} value={b}>{b || 'Unknown'}</option>)}</select></Field>
        <Field label="City"><input {...bind('city')} /></Field>
        <Field label="State"><input {...bind('state')} /></Field>
        <Field label="Height (cm)"><input type="number" {...bind('height_cm')} /></Field>
      </div>
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Mobile verification</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="OTP code" hint="We verify your mobile number before creating the account.">
            <input className="input tracking-[0.4em]" inputMode="numeric" maxLength={6} required {...bind('otp_code')} placeholder="••••••" />
          </Field>
          <div className="flex items-end">
            <button type="button" className="btn-secondary w-full" onClick={sendOtp} disabled={sending}>{sending ? 'Sending…' : otp ? 'Resend OTP' : 'Send OTP'}</button>
          </div>
        </div>
        {otp?.demo_code && (
          <div className="mt-3 rounded-xl border border-dashed border-sky-300 bg-sky-50 px-4 py-3 text-sm text-sky-800">
            Demo OTP: <b className="text-lg tracking-[0.3em]">{otp.demo_code}</b>
            <p className="mt-1 text-xs text-sky-700">No SMS gateway is connected in this demo, so the code is shown here.</p>
          </div>
        )}
      </div>
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Emergency contact</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name"><input {...bind('emergency_name')} /></Field>
          <Field label="Relation"><input {...bind('emergency_relation')} placeholder="Spouse" /></Field>
          <Field label="Phone"><input {...bind('emergency_phone')} /></Field>
        </div>
      </div>
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Creating Health ID…' : 'Create my Health ID'}</button>
    </form>
  );
}

function DoctorForm({ onDone }) {
  const { data: hospitals } = useFetch('/public/hospitals');
  const [v, bind] = useForm({ hospital_id: '', experience_years: 0 });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/auth/register/doctor', v);
      onDone(r.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <Alert tone="blue">Your hospital administrator verifies your medical license before your account is activated.</Alert>
      <div className="grid gap-4 sm:grid-cols-2"><Account bind={bind} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hospital">
          <select required {...bind('hospital_id')}>
            <option value="">Select hospital…</option>
            {hospitals?.map((h) => <option key={h.id} value={h.id}>{h.name} — {h.city}</option>)}
          </select>
        </Field>
        <Field label="Specialization"><input required {...bind('specialization')} placeholder="Cardiology" /></Field>
        <Field label="Medical council reg. / license no."><input required {...bind('license_no')} placeholder="MMC-2015-12345" /></Field>
        <Field label="Qualification"><input required {...bind('qualification')} placeholder="MBBS, MD" /></Field>
        <Field label="Experience (years)"><input type="number" min={0} {...bind('experience_years')} /></Field>
      </div>
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Submitting…' : 'Submit for verification'}</button>
    </form>
  );
}

function HospitalForm({ onDone }) {
  const [h, bindH, setH] = useForm({ type: 'Multi-speciality', beds: '', services: [] });
  const [a, bindA] = useForm({});
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/auth/register/hospital', { hospital: h, admin: a, license_doc: doc?.dataUrl || null });
      onDone(r.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <Alert tone="blue">Hospitals join the network after verification by the MedNexus network administrator.</Alert>
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Hospital details</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hospital name"><input required {...bindH('name')} /></Field>
          <Field label="License / registration number"><input required {...bindH('reg_no')} placeholder="MH/PUN/2024/001" /></Field>
          <Field label="Type">
            <select {...bindH('type')}>{['Multi-speciality', 'Super-speciality', 'General', 'Clinic', 'Diagnostic Centre', 'Government'].map((t) => <option key={t}>{t}</option>)}</select>
          </Field>
          <Field label="Beds"><input type="number" min={0} {...bindH('beds')} /></Field>
          <Field label="Address" className="sm:col-span-2"><input required {...bindH('address')} /></Field>
          <Field label="City"><input required {...bindH('city')} /></Field>
          <Field label="State"><input required {...bindH('state')} /></Field>
          <Field label="Phone"><input required {...bindH('phone')} /></Field>
          <Field label="Official email"><input type="email" required {...bindH('email')} /></Field>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">Services offered</p>
        <Services options={HOSPITAL_SERVICES} value={h.services} onChange={(services) => setH({ ...h, services })} />
      </div>
      <DocUpload label="License document" value={doc} onChange={setDoc} />
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Administrator account</p>
        <div className="grid gap-4 sm:grid-cols-2"><Account bind={bindA} /></div>
      </div>
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Submitting…' : 'Register hospital'}</button>
    </form>
  );
}

function LabForm({ onDone }) {
  const [l, bindL, setL] = useForm({ type: 'Diagnostic Laboratory', services: [] });
  const [a, bindA] = useForm({});
  const [doc, setDoc] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!l.services.length) return toast.error('Select at least one service your lab offers');
    setBusy(true);
    try {
      const r = await api.post('/auth/register/lab', { lab: l, admin: a, license_doc: doc?.dataUrl || null });
      onDone(r.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <Alert tone="blue">Laboratories join after the network administrator verifies the license document.</Alert>
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Laboratory details</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Lab name"><input required {...bindL('name')} placeholder="Citycare Diagnostics" /></Field>
          <Field label="License number"><input required {...bindL('license_no')} placeholder="MH-LAB-2024-0000" /></Field>
          <Field label="Address" className="sm:col-span-2"><input required {...bindL('address')} /></Field>
          <Field label="City"><input required {...bindL('city')} /></Field>
          <Field label="State"><input required {...bindL('state')} /></Field>
          <Field label="Phone"><input required {...bindL('phone')} /></Field>
          <Field label="Official email"><input type="email" required {...bindL('email')} /></Field>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold text-slate-800">Services offered</p>
        <Services options={LAB_SERVICES} value={l.services} onChange={(services) => setL({ ...l, services })} />
        <p className="mt-1.5 text-xs text-slate-500">Your dashboard will only show the services you enable here.</p>
      </div>
      <DocUpload label="License document" value={doc} onChange={setDoc} />
      <div>
        <p className="mb-3 text-sm font-semibold text-slate-800">Administrator account</p>
        <div className="grid gap-4 sm:grid-cols-2"><Account bind={bindA} /></div>
      </div>
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Submitting…' : 'Register laboratory'}</button>
    </form>
  );
}