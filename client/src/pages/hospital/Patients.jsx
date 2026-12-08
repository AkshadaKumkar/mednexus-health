import { useState } from 'react';
import toast from 'react-hot-toast';
import { Users, UserPlus, Search } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, Badge, Avatar, Modal, Field, Alert } from '../../components/ui';
import HealthCard from '../../components/HealthCard';
import { Cred } from './Doctors';

export default function HospitalPatients() {
  const { data, reload } = useFetch('/hospital/patients');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(null);
  const [q, setQ] = useState('');
  if (!data) return <PageLoader />;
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
            { key: 'name', label: 'Patient', render: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} className="h-9 w-9 text-xs" /><div><p className="font-semibold">{p.name}</p><p className="font-mono text-xs text-slate-500">{p.health_id}</p></div></div> },
            { key: 'age', label: 'Age / Sex', render: (p) => `${p.age} / ${p.gender?.[0]}` },
            { key: 'blood_group', label: 'Blood' },
            { key: 'phone', label: 'Contact', render: (p) => <div><p>{p.phone}</p><p className="text-xs text-slate-500">{p.email}</p></div> },
            { key: 'last_visit', label: 'Last visit here', render: (p) => fmtDate(p.last_visit) },
            { key: 'registered_here', label: '', render: (p) => (p.registered_here ? <Badge tone="teal">Registered here</Badge> : null) },
          ]}
        />
      </div>
      <WalkIn open={open} onClose={() => setOpen(false)} onCreated={(c) => { setOpen(false); setCreated(c); reload(); }} />
      <Modal open={!!created} onClose={() => setCreated(null)} title="Patient registered" size="lg">
        {created && (
          <div className="space-y-5">
            <Alert tone="green">Print the health card for the patient. They can sign in with the credentials below and should change the password.</Alert>
            <HealthCard patient={{ ...created, health_id: created.healthId }} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Cred label="Health ID" value={created.healthId} />
              <Cred label="Temporary password" value={created.tempPassword} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function WalkIn({ open, onClose, onCreated }) {
  const [f, setF] = useState({ gender: 'Male', blood_group: '' });
  const [busy, setBusy] = useState(false);
  const b = (k, extra = {}) => ({ className: 'input', value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const submit = async (e) => {
    e.preventDefault();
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
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Full name" className="sm:col-span-2"><input required {...b('name')} /></Field>
          <Field label="Date of birth"><input type="date" required max={new Date().toISOString().slice(0, 10)} {...b('dob')} /></Field>
          <Field label="Gender"><select {...b('gender')}><option>Male</option><option>Female</option><option>Other</option></select></Field>
          <Field label="Blood group"><select {...b('blood_group')}>{['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((x) => <option key={x} value={x}>{x || 'Unknown'}</option>)}</select></Field>
          <Field label="Mobile"><input required {...b('phone')} /></Field>
          <Field label="Email" hint="Used as sign-in ID" className="sm:col-span-2"><input type="email" required {...b('email')} /></Field>
          <Field label="City"><input {...b('city')} /></Field>
          <Field label="Emergency contact name"><input {...b('emergency_name')} /></Field>
          <Field label="Relation"><input {...b('emergency_relation')} /></Field>
          <Field label="Emergency phone"><input {...b('emergency_phone')} /></Field>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Registering…' : 'Register & issue card'}</button></div>
      </form>
    </Modal>
  );
}
