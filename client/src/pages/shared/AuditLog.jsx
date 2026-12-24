import { useState } from 'react';
import toast from 'react-hot-toast';
import { ScrollText, ShieldCheck, ShieldAlert, Search, Siren } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDateTime, ROLE_LABEL } from '../../lib/utils';
import { PageHeader, PageLoader, Table, Badge, Alert } from '../../components/ui';

const ACTION_TONE = (a) => {
  if (/EMERGENCY/.test(a)) return 'red';
  if (/REVOKED|DENIED|SUSPENDED|REJECTED|DELETED|FAILED/.test(a)) return 'amber';
  if (/APPROVED|VERIFIED|ACTIVE|CREATED|ADDED|UPLOADED|REGISTERED|ONBOARDED/.test(a)) return 'green';
  if (/VIEWED|LOOKUP|EXPORTED/.test(a)) return 'blue';
  return 'slate';
};

const isEmergency = (a) => !!a.emergency || /^EMERGENCY_/.test(a.action);
const isBreakGlass = (a) => a.emergency === true || a.action === 'EMERGENCY_ACCESS' || a.action === 'EMERGENCY_CARD_VIEWED';

function parseDetails(d) {
  if (!d) return '';
  try {
    const o = JSON.parse(d);
    return Object.entries(o)
      .filter(([, v]) => v != null && typeof v !== 'object')
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`)
      .join(' · ');
  } catch {
    return String(d).slice(0, 120);
  }
}

export default function AuditLog({ scope }) {
  const [emergency, setEmergency] = useState(false);
  const [q, setQ] = useState('');
  const [verify, setVerify] = useState(null);
  const emergencyActive = scope !== 'admin' && emergency;
  const url = scope === 'admin' ? '/admin/audit?limit=1000' : `/hospital/audit?limit=1000${emergencyActive ? '&emergency=1' : ''}`;
  const { data } = useFetch(url);

  const runVerify = async () => {
    try {
      const r = await api.get('/admin/audit/verify');
      setVerify(r);
      r.valid ? toast.success('Audit chain intact') : toast.error('Tampering detected');
    } catch (e) {
      toast.error(e.message);
    }
  };

  const rows = (data || [])
    .filter((a) => scope !== 'admin' || !isBreakGlass(a))
    .filter((a) => !emergencyActive || isEmergency(a))
    .filter((a) => !q || `${a.action} ${a.actor_name} ${a.patient_name ?? ''} ${a.details ?? ''}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader
        title="Audit Ledger"
        subtitle={scope === 'admin' ? 'Tamper-evident, hash-chained log of every action across the network' : 'Every access and change made by your hospital staff'}
        icon={ScrollText}
        actions={scope === 'admin' && <button className="btn-primary" onClick={runVerify}><ShieldCheck className="h-4 w-4" /> Verify chain integrity</button>}
      />
      {verify && (
        verify.valid
          ? <Alert tone="green" icon={ShieldCheck} title="Ledger verified" className="mb-4">All {verify.total} entries are cryptographically linked. Head hash <span className="font-mono text-xs">{verify.head?.slice(0, 24)}…</span></Alert>
          : <Alert tone="red" icon={ShieldAlert} title="Integrity failure" className="mb-4">The chain breaks at entry #{verify.brokenAt}. Records after this point may have been altered.</Alert>
      )}
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="relative w-full max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search action, user, patient…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {scope !== 'admin' && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-rose-600" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} />
              <Siren className="h-4 w-4 text-rose-600" /> Emergency only
            </label>
          )}
          <span className="ml-auto text-xs text-slate-500">{rows.length} entries</span>
        </div>
        {!data ? <PageLoader /> : (
          <Table
            rows={rows}
            empty={{ title: 'No entries', icon: ScrollText }}
            columns={[
              { key: 'ts', label: 'Time', render: (a) => <span className="whitespace-nowrap text-xs">{fmtDateTime(a.ts)}</span> },
              { key: 'action', label: 'Action', render: (a) => <Badge tone={ACTION_TONE(a.action)} icon={scope !== 'admin' && isEmergency(a) ? Siren : undefined}>{a.action.replace(/_/g, ' ')}</Badge> },
              { key: 'actor_name', label: 'By', render: (a) => <div><p className="font-medium">{a.actor_name || 'System'}</p><p className="text-xs text-slate-500">{ROLE_LABEL[a.actor_role] || a.actor_role}</p></div> },
              { key: 'patient_name', label: 'Patient', render: (a) => a.patient_name || '—' },
              ...(scope === 'admin' ? [{ key: 'hospital_name', label: 'Hospital', render: (a) => a.hospital_name || '—' }] : []),
              { key: 'details', label: 'Details', render: (a) => <span className="line-clamp-2 max-w-xs text-xs text-slate-500">{parseDetails(a.details)}</span> },
              { key: 'hash', label: 'Hash', render: (a) => <span className="font-mono text-[10px] text-slate-400" title={a.hash}>{a.hash?.slice(0, 10)}</span> },
            ]}
          />
        )}
      </div>
    </div>
  );
}
