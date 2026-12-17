import { useState } from 'react';
import toast from 'react-hot-toast';
import { Settings as Cog, KeyRound, UserCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ROLE_LABEL } from '../lib/utils';
import { PageHeader, Field, Avatar, Badge } from '../components/ui';

export default function Settings() {
  const { user } = useAuth();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.next !== f.confirm) return toast.error('New passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { current: f.current, next: f.next });
      toast.success('Password updated');
      setF({ current: '', next: '', confirm: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHeader title="Account settings" subtitle="Manage your sign-in and security" icon={Cog} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-6">
          <div className="flex items-center gap-4">
            <Avatar name={user.name} className="h-14 w-14 text-lg" />
            <div>
              <p className="text-lg font-bold text-slate-900">{user.name}</p>
              <Badge tone="blue">{ROLE_LABEL[user.role]}</Badge>
            </div>
          </div>
          <dl className="mt-6 space-y-3 text-sm">
            <div><dt className="text-slate-500">Email</dt><dd className="font-medium">{user.email}</dd></div>
            <div><dt className="text-slate-500">Phone</dt><dd className="font-medium">{user.phone || '—'}</dd></div>
            {user.hospital && <div><dt className="text-slate-500">Hospital</dt><dd className="font-medium">{user.hospital.name} ({user.hospital.code})</dd></div>}
            {user.patient && <div><dt className="text-slate-500">Health ID</dt><dd className="font-mono font-semibold text-sky-700">{user.patient.health_id}</dd></div>}
            {user.doctor && <div><dt className="text-slate-500">License</dt><dd className="font-medium">{user.doctor.license_no}</dd></div>}
          </dl>
        </div>
        <form onSubmit={submit} className="card space-y-4 p-6 lg:col-span-2">
          <h3 className="flex items-center gap-2 font-semibold text-slate-900"><KeyRound className="h-4 w-4 text-sky-600" /> Change password</h3>
          <Field label="Current password"><input type="password" className="input" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password" hint="Min 8 characters, letters and numbers"><input type="password" className="input" required minLength={8} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
            <Field label="Confirm new password"><input type="password" className="input" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button></div>
          <p className="flex items-center gap-2 text-xs text-slate-500"><UserCircle className="h-4 w-4" /> Sessions expire automatically after 8 hours of sign-in.</p>
        </form>
      </div>
    </div>
  );
}
