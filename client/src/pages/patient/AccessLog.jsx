import { useState } from 'react';
import { Eye, Siren, ScrollText, Hash } from 'lucide-react';
import { useFetch, fmtDateTime, ROLE_LABEL, titleCase } from '../../lib/utils';
import { PageHeader, PageLoader, Badge, Table } from '../../components/ui';

const TONE = { RECORD_VIEWED: 'blue', EMERGENCY_ACCESS: 'red', EMERGENCY_CARD_VIEWED: 'red', CONSENT_APPROVED: 'green', CONSENT_REVOKED: 'amber', CONSENT_REQUESTED: 'amber', ENCOUNTER_CREATED: 'violet' };
const isEmergency = (a) => !!a.emergency || /^EMERGENCY_/.test(a.action);

export default function PatientAccessLog() {
  const { data } = useFetch('/patients/me/access-log');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  if (!data) return <PageLoader />;
  const views = data.filter((a) => /VIEW|SUMMARY|FHIR|DOCUMENT_DOWNLOADED/.test(a.action) && a.actor_role !== 'patient');
  const emergencies = data.filter(isEmergency);
  const rows = emergencyOnly ? emergencies : data;
  return (
    <div className="space-y-6">
      <PageHeader title="Who accessed my record" subtitle="A tamper-evident log of every view, change and consent decision" icon={ScrollText} />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-xs font-semibold text-slate-500 uppercase">Total events</p><p className="text-2xl font-bold">{data.length}</p></div>
        <div className="card p-5"><p className="flex items-center gap-1 text-xs font-semibold text-slate-500 uppercase"><Eye className="h-3.5 w-3.5" />Views by others</p><p className="text-2xl font-bold">{views.length}</p></div>
        <div className="card p-5"><p className="flex items-center gap-1 text-xs font-semibold text-rose-600 uppercase"><Siren className="h-3.5 w-3.5" />Emergency events</p><p className="text-2xl font-bold text-rose-600">{emergencies.length}</p></div>
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" className="h-4 w-4 accent-rose-600" checked={emergencyOnly} onChange={(e) => setEmergencyOnly(e.target.checked)} />
            <Siren className="h-4 w-4 text-rose-600" /> Emergency only
          </label>
          <span className="ml-auto text-xs text-slate-500">{rows.length} entries</span>
        </div>
        <Table
          rows={rows}
          columns={[
            { key: 'ts', label: 'When', render: (a) => <span className="whitespace-nowrap">{fmtDateTime(a.ts)}</span> },
            { key: 'actor', label: 'Who', render: (a) => <div><p className="font-semibold">{a.actor_role === 'doctor' ? 'Dr. ' : ''}{a.actor_name || 'Public / System'}</p><p className="text-xs text-slate-500">{ROLE_LABEL[a.actor_role] || 'Unauthenticated'}{a.hospital_name ? ` · ${a.hospital_name}` : ''}</p></div> },
            { key: 'action', label: 'Action', render: (a) => <div className="flex items-center gap-1.5"><Badge tone={TONE[a.action] || 'slate'}>{titleCase(a.action)}</Badge>{isEmergency(a) ? <Siren className="h-4 w-4 text-rose-500" /> : null}</div> },
            { key: 'hash', label: 'Ledger hash', render: (a) => <span className="flex items-center gap-1 font-mono text-[11px] text-slate-400"><Hash className="h-3.5 w-3.5" />{a.hash.slice(0, 16)}…</span> },
          ]}
          empty={{ title: emergencyOnly ? 'No emergency events' : 'No activity yet', icon: emergencyOnly ? Siren : undefined }}
        />
      </div>
    </div>
  );
}
