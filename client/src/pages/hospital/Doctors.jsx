import { useState } from 'react';
import toast from 'react-hot-toast';
import { UserPlus, Check, Ban, RotateCcw, Copy, Phone, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate, timeAgo } from '../../lib/utils';
import { Table, StatusBadge, Avatar, Modal, Field, Alert, Spinner } from '../../components/ui';

const DUTY = {
  available: { label: 'Available', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  on_duty: { label: 'On duty', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  off_duty: { label: 'Off duty', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export function ManageDoctorsModal({ onClose, onChanged }) {
  const { data, error, reload } = useFetch('/hospital/doctors');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState(null);
  const changed = () => { reload(); onChanged?.(); };
  const setStatus = async (d, status) => {
    if (status !== 'active' && !confirm(`${status === 'suspended' ? 'Suspend' : 'Reject'} Dr. ${d.name}? All their active patient access will be revoked.`)) return;
    try {
      await api.patch(`/hospital/doctors/${d.user_id}`, { status });
      toast.success(`Dr. ${d.name} ${status}`);
      changed();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const setDuty = async (d, duty_status) => {
    try {
      await api.patch(`/hospital/doctors/${d.user_id}`, { duty_status });
      toast.success(`Dr. ${d.name} marked ${DUTY[duty_status].label.toLowerCase()}`);
      changed();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const removeDoctor = async (d) => {
    if (!confirm(`Delete Dr. ${d.name}? Their account, patient assignments and access will be removed permanently.`)) return;
    try {
      await api.del(`/hospital/doctors/${d.user_id}`);
      toast.success(`Dr. ${d.name} deleted`);
      changed();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <Modal open onClose={onClose} title="Manage doctors" size="2xl">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">Verify licenses, set duty status and manage your medical staff.</p>
            <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> Add doctor</button>
          </div>
          {error && !data && <Alert tone="red" title="Could not load doctors">{error.message}</Alert>}
          {!data ? (
            <div className="flex justify-center py-10"><Spinner className="h-6 w-6 text-blue-600" /></div>
          ) : (
            <Table
              rows={data}
              rowKey="user_id"
              empty={{ title: 'No doctors yet', text: 'Add your first doctor to get started.' }}
              columns={[
                { key: 'name', label: 'Doctor', render: (d) => <div className="flex items-center gap-3"><Avatar name={d.name} className="h-9 w-9 text-xs" /><div><p className="font-semibold">Dr. {d.name}</p><p className="text-xs text-slate-500">{d.email}</p></div></div> },
                { key: 'specialization', label: 'Specialization', render: (d) => <div><p>{d.specialization}</p><p className="text-xs text-slate-500">{d.qualification} · {d.experience_years} yrs</p></div> },
                { key: 'license_no', label: 'License', render: (d) => <span className="font-mono text-xs">{d.license_no}</span> },
                { key: 'phone', label: 'Phone', render: (d) => (d.phone ? <div className="flex items-center gap-1.5"><span className="font-semibold text-slate-800">{d.phone}</span><a href={`tel:${d.phone}`} className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-700 ring-1 ring-teal-200 ring-inset hover:bg-teal-100" aria-label={`Call Dr. ${d.name}`}><Phone className="h-3 w-3" /> Call</a></div> : '—') },
                {
                  key: 'duty_status', label: 'Duty', render: (d) => (
                    d.status === 'active' ? (
                      <select aria-label={`Duty status for Dr. ${d.name}`} value={d.duty_status || 'available'} onChange={(e) => setDuty(d, e.target.value)} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${(DUTY[d.duty_status] || DUTY.available).cls}`}>
                        {Object.entries(DUTY).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                    ) : <span className="text-xs text-slate-400">—</span>
                  ),
                },
                { key: 'last_login', label: 'Last active', render: (d) => (d.last_login ? timeAgo(d.last_login) : `Joined ${fmtDate(d.created_at)}`) },
                { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status} /> },
                {
                  key: 'actions', label: '', className: 'text-right', render: (d) => (
                    <div className="flex flex-wrap justify-end gap-1">
                      {d.status === 'pending' && <><button className="btn-ghost btn-sm text-emerald-700" onClick={() => setStatus(d, 'active')}><Check className="h-3.5 w-3.5" /> Verify</button><button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(d, 'rejected')}><Ban className="h-3.5 w-3.5" /> Reject</button></>}
                      {d.status === 'active' && <button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(d, 'suspended')}><Ban className="h-3.5 w-3.5" /> Suspend</button>}
                      {['suspended', 'rejected'].includes(d.status) && <button className="btn-ghost btn-sm" onClick={() => setStatus(d, 'active')}><RotateCcw className="h-3.5 w-3.5" /> Reactivate</button>}
                      <button className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50" onClick={() => removeDoctor(d)} aria-label={`Delete Dr. ${d.name}`}><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </div>
      </Modal>
      <AddDoctor open={open} onClose={() => setOpen(false)} onCreated={(c) => { setOpen(false); setCreated(c); changed(); }} />
      <Modal open={!!created} onClose={() => setCreated(null)} title="Doctor account created" size="sm">
        {created && (
          <div className="space-y-4">
            <Alert tone="green">Share these credentials securely. The doctor should change the password on first sign-in.</Alert>
            <Cred label="Email" value={created.email} />
            <Cred label="Temporary password" value={created.tempPassword} />
          </div>
        )}
      </Modal>
    </>
  );
}

export function Cred({ label, value }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3">
      <div><p className="text-xs text-slate-500">{label}</p><p className="font-mono font-semibold text-slate-900">{value}</p></div>
      <button className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(value); toast.success('Copied'); }}><Copy className="h-3.5 w-3.5" /></button>
    </div>
  );
}

function AddDoctor({ open, onClose, onCreated }) {
  const [f, setF] = useState({ experience_years: 0 });
  const [busy, setBusy] = useState(false);
  const b = (k, extra = {}) => ({ className: 'input', value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      onCreated(await api.post('/hospital/doctors', f));
      setF({ experience_years: 0 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add doctor">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input required {...b('name')} /></Field>
          <Field label="Email"><input type="email" required {...b('email')} /></Field>
          <Field label="Phone"><input required {...b('phone')} /></Field>
          <Field label="Specialization"><input required {...b('specialization')} /></Field>
          <Field label="License no."><input required {...b('license_no')} /></Field>
          <Field label="Qualification"><input required {...b('qualification')} /></Field>
          <Field label="Experience (years)"><input type="number" min={0} {...b('experience_years')} /></Field>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button></div>
      </form>
    </Modal>
  );
}
