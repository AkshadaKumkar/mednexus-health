import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Search, AlertTriangle, Siren, ScanLine, Send } from 'lucide-react';
import { useFetch, fmtDate, fmtDateTime } from '../../lib/utils';
import { PageHeader, PageLoader, Table, Badge, Avatar } from '../../components/ui';

export default function DoctorPatients() {
  const { data } = useFetch('/doctor/patients');
  const [q, setQ] = useState('');
  const nav = useNavigate();
  if (!data) return <PageLoader />;
  const rows = data.filter((p) => !q || `${p.name} ${p.health_id} ${p.chronic || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="My Patients" subtitle="Assigned patients and records you can access after consent" icon={Users}
        actions={<Link to="/doctor/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Find new patient</Link>} />
      <div className="card">
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, Health ID, condition…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <Table
          rows={rows}
          onRowClick={(p) => { if (p.has_consent) nav(`/doctor/patients/${p.id}`); }}
          empty={{ title: 'No patients yet', text: 'Patients assigned by the front desk or who grant consent appear here.' }}
          columns={[
            { key: 'name', label: 'Patient', render: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} className="h-9 w-9 text-xs" /><div><p className="font-semibold text-slate-900">{p.name}</p><p className="font-mono text-xs text-slate-500">{p.health_id}</p><div className="mt-1 flex flex-wrap gap-1">{p.source === 'assigned' && !p.has_consent && <Badge tone="amber">Assigned · identity only</Badge>}{p.incomplete && <Badge tone="slate">Incomplete record</Badge>}</div></div></div> },
            { key: 'age', label: 'Age / Sex', render: (p) => `${p.age ?? '—'} / ${p.gender?.[0] || '—'}` },
            { key: 'blood_group', label: 'Blood' },
            { key: 'chronic', label: 'Chronic conditions', render: (p) => <div className="flex flex-wrap items-center gap-1">{p.severe_allergies ? <Badge tone="red" icon={AlertTriangle}>Allergy</Badge> : null}<span className="text-sm">{p.chronic || (p.has_consent ? '—' : 'Hidden until consent')}</span></div> },
            { key: 'last_visit', label: 'Last visit', render: (p) => fmtDate(p.last_visit) },
            {
              key: 'access', label: 'Access', render: (p) => {
                if (!p.has_consent) return p.pending_request ? <Badge tone="amber">Request pending</Badge> : <Badge tone="blue">Consent needed</Badge>;
                return p.emergency ? <Badge tone="red" icon={Siren}>{fmtDateTime(p.expires_at)}</Badge> : <span className="text-sm">{fmtDate(p.expires_at)}</span>;
              },
            },
            {
              key: 'actions', label: '', className: 'text-right', render: (p) => (
                p.has_consent
                  ? <button className="btn-ghost btn-sm" onClick={() => nav(`/doctor/patients/${p.id}`)}>Open record</button>
                  : p.pending_request
                    ? <span className="text-xs text-slate-400">Awaiting patient</span>
                    : <button className="btn-ghost btn-sm text-sky-700" onClick={() => nav(`/doctor/scan?q=${encodeURIComponent(p.health_id)}`)}><Send className="h-3.5 w-3.5" /> Request access</button>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
