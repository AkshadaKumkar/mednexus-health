import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserRound, Stethoscope, Building2, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useFetch } from '../lib/utils';
import { Field, Tabs, Alert } from '../components/ui';
import { AuthShell } from './Login';

const BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function Register() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('tab') || 'patient');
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
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'patient', label: 'Patient', icon: UserRound },
              { id: 'doctor', label: 'Doctor', icon: Stethoscope },
              { id: 'hospital', label: 'Hospital', icon: Building2 },
            ]}
          />
          <div className="mt-6">
            {tab === 'patient' && <PatientForm />}
            {tab === 'doctor' && <DoctorForm onDone={setDone} />}
            {tab === 'hospital' && <HospitalForm onDone={setDone} />}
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

function PatientForm() {
  const [v, bind] = useForm({ gender: 'Male', blood_group: '' });
  const [busy, setBusy] = useState(false);
  const { loginWithToken } = useAuth();
  const nav = useNavigate();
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
  const [h, bindH] = useForm({ type: 'Multi-speciality', beds: '' });
  const [a, bindA] = useForm({});
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/auth/register/hospital', { hospital: h, admin: a });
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
          <Field label="Registration number"><input required {...bindH('reg_no')} placeholder="MH/PUN/2024/001" /></Field>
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
        <p className="mb-3 text-sm font-semibold text-slate-800">Administrator account</p>
        <div className="grid gap-4 sm:grid-cols-2"><Account bind={bindA} /></div>
      </div>
      <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Submitting…' : 'Register hospital'}</button>
    </form>
  );
}
