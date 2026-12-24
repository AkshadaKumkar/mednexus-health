import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Users, UserPlus, Search, Link2, TriangleAlert, Eye, ScanLine, Phone, Trash2, Camera } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { toSquareJpeg } from '../../lib/image';
import { PageHeader, PageLoader, Table, Badge, Avatar, Modal, Field, Alert } from '../../components/ui';
import HealthCard from '../../components/HealthCard';
import { Cred } from './Doctors';

export default function HospitalPatients() {
  const { data, reload } = useFetch('/hospital/patients');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(null);
  const [q, setQ] = useState('');
  const [linking, setLinking] = useState(null);
  if (!data) return <PageLoader />;
  const delPatient = async (p) => {
    if (!confirm(`Delete patient ${p.name} (${p.health_id})? Records registered by your hospital are removed permanently; patients only scanned here are removed from your list.`)) return;
    try {
      const r = await api.del(`/hospital/patients/${p.id}`);
      toast.success(r.mode === 'deleted' ? 'Patient deleted' : 'Removed from your hospital list');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const rows = data.filter((p) => !q || `${p.name} ${p.health_id} ${p.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Patients" subtitle="Patients registered or treated at your hospital" icon={Users}
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> Walk-in registration</button>} />
      <div className="card">
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, Health ID, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <Table
          rows={rows}
          empty={{ title: 'No patients yet' }}
          columns={[
            { key: 'name', label: 'Patient', render: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} className="h-9 w-9 text-xs" /><div><Link to={`/hospital/patients/${p.id}`} className="font-semibold hover:text-blue-700 hover:underline">{p.name}</Link><p className="font-mono text-xs text-slate-500">{p.health_id}</p><div className="mt-1 flex flex-wrap gap-1">{p.scanned_here && <Badge tone="blue" icon={ScanLine}>Scanned here</Badge>}{p.incomplete && <Badge tone="amber" icon={TriangleAlert}>Incomplete{p.linked_to ? ' · linked' : ''}</Badge>}{p.emergency && <Badge tone="red">Emergency</Badge>}</div></div></div> },
            { key: 'age', label: 'Age / Sex', render: (p) => `${p.age} / ${p.gender?.[0]}` },
            { key: 'blood_group', label: 'Blood' },
            { key: 'phone', label: 'Contact', render: (p) => <div><div className="flex items-center gap-1.5"><p className="font-semibold text-slate-800">{p.phone || '—'}</p>{p.phone && <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 ring-inset hover:bg-teal-100" aria-label={`Call ${p.name}`}><Phone className="h-3 w-3" /> Call</a>}</div><p className="text-xs text-slate-500">{p.email}</p></div> },
            {
              key: 'assigned', label: 'Assigned doctor', render: (p) => (p.assigned_doctors?.length ? (
                <div className="space-y-0.5">
                  {p.assigned_doctors.map((a) => (
                    <p key={a.doctor_id} className="text-sm font-semibold text-slate-800">Dr. {a.name || '—'}{a.specialization && <span className="font-normal text-slate-500"> · {a.specialization}</span>}</p>
                  ))}
                </div>
              ) : <span className="text-xs text-slate-400">Not assigned</span>),
            },
            { key: 'last_visit', label: 'Last visit here', render: (p) => fmtDate(p.last_visit) },
            { key: 'registered_here', label: '', render: (p) => (p.registered_here ? <Badge tone="teal">Registered here</Badge> : null) },
            { key: 'link', label: '', className: 'text-right', render: (p) => (
              <div className="flex items-center justify-end gap-2">
                {p.incomplete && !p.linked_to && <button className="btn-ghost btn-sm text-sky-700" onClick={() => setLinking(p)}><Link2 className="h-3.5 w-3.5" /> Link record</button>}
                <Link to={`/hospital/patients/${p.id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                <button className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" onClick={() => delPatient(p)} aria-label={`Delete ${p.name}`}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
              </div>
            ) },
          ]}
        />
      </div>
      <WalkIn open={open} onClose={() => setOpen(false)} onCreated={(c) => { setOpen(false); setCreated(c); reload(); }} />
      <LinkPatient patient={linking} onClose={() => setLinking(null)} onLinked={() => { setLinking(null); reload(); }} />
      <Modal open={!!created} onClose={() => setCreated(null)} title="Patient registered" size="lg">
        {created && (
          <div className="space-y-5">
            <Alert tone="green">Print the health card for the patient. They can sign in with the credentials below and should change the password.</Alert>
            <HealthCard patient={{ ...created, health_id: created.healthId }} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Cred label="Health ID" value={created.healthId} />
              <Cred label="Password" value={created.password} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function LinkPatient({ patient, onClose, onLinked }) {
  const [healthId, setHealthId] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/hospital/patients/${patient.id}/link`, { health_id: healthId });
      toast.success('Temporary record linked to the patient profile');
      onLinked();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!patient} onClose={onClose} title="Link temporary record" size="sm">
      {patient && (
        <form onSubmit={submit} className="space-y-4">
          <Alert tone="amber">This emergency record is incomplete. Linking transfers its visits and assignments to the patient's full profile so nothing is duplicated.</Alert>
          <Field label="Patient Health ID" hint={`Temporary record: ${patient.name} · ${patient.health_id}`}>
            <input required className="input font-mono" value={healthId} onChange={(e) => setHealthId(e.target.value.toUpperCase())} placeholder="MNX-1234-5678-9012" />
          </Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Linking…' : 'Link record'}</button></div>
        </form>
      )}
    </Modal>
  );
}

function WalkIn({ open, onClose, onCreated }) {
  const [f, setF] = useState({ gender: 'Male', blood_group: '' });
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const b = (k, extra = {}) => ({ className: 'input', value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const photo = await toSquareJpeg(file);
      setF((prev) => ({ ...prev, photo }));
    } catch (err) {
      toast.error(err.message);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.photo) return toast.error('Upload a patient photo to register and issue the card');
    setBusy(true);
    try {
      onCreated(await api.post('/hospital/patients', f));
      setF({ gender: 'Male', blood_group: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Walk-in patient registration" size="lg">
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          {f.photo ? (
            <img src={f.photo} alt="Patient" className="h-16 w-16 rounded-full object-cover ring-4 ring-sky-100" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 text-slate-400"><Camera className="h-7 w-7" /></div>
          )}
          <div>
            <p className="text-sm font-semibold text-slate-900">Patient photo <span className="text-rose-600">*</span></p>
            <p className="text-xs text-slate-500">Required. Printed on the health card issued after registration.</p>
            <div className="mt-2">
              <button type="button" className="btn-secondary btn-sm" onClick={() => fileRef.current?.click()}><Camera className="h-4 w-4" /> {f.photo ? 'Change photo' : 'Upload photo'}</button>
            </div>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickPhoto} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" className="sm:col-span-2"><input required {...b('name')} /></Field>
          <Field label="Mobile"><input required {...b('phone')} placeholder="+91 98xxxxxxxx" /></Field>
          <Field label="Email" hint="Used as sign-in ID"><input type="email" required {...b('email')} /></Field>
          <Field label="Password" hint="Min 8 characters with a letter and a number" className="sm:col-span-2"><input type="password" required minLength={8} {...b('password')} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date of birth"><input type="date" required max={new Date().toISOString().slice(0, 10)} {...b('dob')} /></Field>
          <Field label="Gender"><select {...b('gender')}><option>Male</option><option>Female</option><option>Other</option></select></Field>
          <Field label="Blood group"><select {...b('blood_group')}>{['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((x) => <option key={x} value={x}>{x || 'Unknown'}</option>)}</select></Field>
          <Field label="City"><input {...b('city')} /></Field>
          <Field label="State"><input {...b('state')} /></Field>
          <Field label="Height (cm)"><input type="number" {...b('height_cm')} /></Field>
        </div>
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-800">Emergency contact</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name"><input {...b('emergency_name')} /></Field>
            <Field label="Relation"><input {...b('emergency_relation')} placeholder="Spouse" /></Field>
            <Field label="Phone"><input {...b('emergency_phone')} /></Field>
          </div>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Registering…' : 'Register & issue card'}</button></div>
      </form>
    </Modal>
  );
}
