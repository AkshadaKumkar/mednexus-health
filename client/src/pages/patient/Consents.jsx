import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, Check, X, KeyRound, Siren, Clock, Building2, Copy } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate, fmtDateTime } from '../../lib/utils';
import { PageHeader, PageLoader, Badge, StatusBadge, Empty, Avatar, Modal, Field } from '../../components/ui';

export default function PatientConsents() {
  const { data, reload } = useFetch('/consents');
  const [approving, setApproving] = useState(null);
  const [days, setDays] = useState(30);
  const [code, setCode] = useState(null);

  useEffect(() => {
    const h = () => reload();
    window.addEventListener('mnx:consent', h);
    return () => window.removeEventListener('mnx:consent', h);
  }, [reload]);

  if (!data) return <PageLoader />;
  const pending = data.filter((c) => c.status === 'pending');
  const active = data.filter((c) => c.effective_status === 'approved');
  const history = data.filter((c) => c.status !== 'pending' && c.effective_status !== 'approved');

  const decide = async (c, approve, d) => {
    try {
      await api.post(`/consents/${c.id}/decision`, { approve, days: d });
      toast.success(approve ? `Access granted to Dr. ${c.doctor_name}` : 'Request declined');
      setApproving(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const revoke = async (c) => {
    if (!confirm(`Revoke Dr. ${c.doctor_name}'s access to your records?`)) return;
    try {
      await api.post(`/consents/${c.id}/revoke`);
      toast.success('Access revoked');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const genCode = async () => {
    try {
      setCode(await api.post('/patients/me/share-code'));
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Access & Consent" subtitle="You decide which doctors can see your records, and for how long" icon={ShieldCheck}
        actions={<button className="btn-primary" onClick={genCode}><KeyRound className="h-4 w-4" /> Generate share code</button>} />

      <section className="card">
        <div className="border-b border-slate-100 px-5 py-4"><h3 className="font-semibold text-slate-900">Pending requests <Badge tone="amber">{pending.length}</Badge></h3></div>
        {pending.length ? pending.map((c) => (
          <div key={c.id} className="flex flex-col gap-4 border-b border-slate-100 p-5 last:border-0 md:flex-row md:items-center">
            <Avatar name={c.doctor_name} />
            <div className="flex-1">
              <p className="font-semibold text-slate-900">Dr. {c.doctor_name} <span className="font-normal text-slate-500">· {c.specialization}</span></p>
              <p className="flex items-center gap-1 text-sm text-slate-500"><Building2 className="h-3.5 w-3.5" />{c.hospital_name}, {c.hospital_city}</p>
              <p className="mt-1 text-sm text-slate-700">Purpose: <i>"{c.purpose}"</i> · requested {fmtDateTime(c.requested_at)} · for {c.requested_days || 30} days</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={() => decide(c, false)}><X className="h-4 w-4" /> Decline</button>
              <button className="btn-primary" onClick={() => { setApproving(c); setDays(c.requested_days || 30); }}><Check className="h-4 w-4" /> Approve</button>
            </div>
          </div>
        )) : <Empty title="No pending requests" text="When a doctor requests access to your records, it will appear here." />}
      </section>

      <section className="card">
        <div className="border-b border-slate-100 px-5 py-4"><h3 className="font-semibold text-slate-900">Doctors with access <Badge tone="green">{active.length}</Badge></h3></div>
        {active.length ? (
          <div className="grid gap-4 p-5 md:grid-cols-2">
            {active.map((c) => (
              <div key={c.id} className={`rounded-xl border p-4 ${c.emergency ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={c.doctor_name} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">Dr. {c.doctor_name}</p>
                    <p className="text-xs text-slate-500">{c.specialization} · {c.hospital_name}</p>
                    {c.emergency ? <Badge tone="red" icon={Siren} className="mt-2">Emergency access</Badge> : null}
                    <p className="mt-2 text-sm text-slate-600">{c.emergency ? c.reason : c.purpose}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3 w-3" />Expires {fmtDateTime(c.expires_at)}</p>
                  </div>
                </div>
                <button className="btn-danger btn-sm mt-3 w-full" onClick={() => revoke(c)}>Revoke access</button>
              </div>
            ))}
          </div>
        ) : <Empty title="No doctor currently has access" />}
      </section>

      <section className="card">
        <div className="border-b border-slate-100 px-5 py-4"><h3 className="font-semibold text-slate-900">History</h3></div>
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100">
              <thead className="bg-slate-50"><tr><th className="th w-16">Sr. No.</th><th className="th">Doctor</th><th className="th">Purpose</th><th className="th">Status</th><th className="th">Decided</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((c, i) => (
                  <tr key={c.id}>
                    <td className="td w-16 font-semibold text-slate-500">{i + 1}</td>
                    <td className="td"><p className="font-semibold">Dr. {c.doctor_name}</p><p className="text-xs text-slate-500">{c.hospital_name}</p></td>
                    <td className="td">{c.emergency ? <span className="text-rose-700">Emergency: {c.reason}</span> : c.purpose}</td>
                    <td className="td"><StatusBadge status={c.effective_status} /></td>
                    <td className="td">{fmtDate(c.decided_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty title="No history yet" />}
      </section>

      <Modal open={!!approving} onClose={() => setApproving(null)} title="Approve access"
        footer={<><button className="btn-secondary" onClick={() => setApproving(null)}>Cancel</button><button className="btn-primary" onClick={() => decide(approving, true, Number(days))}>Grant access</button></>}>
        {approving && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Dr. <b>{approving.doctor_name}</b> ({approving.hospital_name}) will be able to view your full medical record and add visit notes until access expires.</p>
            <Field label="Access duration">
              <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
                {[1, 7, 15, 30, 90, 180, 365].map((d) => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}
              </select>
            </Field>
            <p className="text-xs text-slate-500">You can revoke access at any time.</p>
          </div>
        )}
      </Modal>

      <Modal open={!!code} onClose={() => setCode(null)} title="One-time share code" size="sm">
        {code && (
          <div className="text-center">
            <p className="text-sm text-slate-600">Tell this code to your doctor at the clinic. It grants access for up to 7 days and expires in 10 minutes.</p>
            <div className="my-6 flex items-center justify-center gap-2">
              {code.code.split('').map((d, i) => <span key={i} className="flex h-14 w-11 items-center justify-center rounded-xl bg-blue-100 font-mono text-2xl font-bold text-blue-800 ring-1 ring-blue-200">{d}</span>)}
            </div>
            <button className="btn-secondary btn-sm" onClick={() => { navigator.clipboard?.writeText(code.code); toast.success('Copied'); }}><Copy className="h-3.5 w-3.5" /> Copy</button>
            <p className="mt-4 text-xs text-slate-500">Valid until {fmtDateTime(code.expires)}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
