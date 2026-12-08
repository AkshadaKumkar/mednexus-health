import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, Search, AlertTriangle, Siren, ScanLine } from 'lucide-react';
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
      <PageHeader title="My Patients" subtitle="Patients who have granted you access" icon={Users}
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
          onRowClick={(p) => nav(`/doctor/patients/${p.id}`)}
          empty={{ title: 'No patients with active access', text: 'Scan a health card or enter a Health ID to request access.' }}
          columns={[
            { key: 'name', label: 'Patient', render: (p) => <div className="flex items-center gap-3"><Avatar name={p.name} className="h-9 w-9 text-xs" /><div><p className="font-semibold text-slate-900">{p.name}</p><p className="font-mono text-xs text-slate-500">{p.health_id}</p></div></div> },
            { key: 'age', label: 'Age / Sex', render: (p) => `${p.age ?? '—'} / ${p.gender?.[0] || '—'}` },
            { key: 'blood_group', label: 'Blood' },
            { key: 'chronic', label: 'Chronic conditions', render: (p) => <div className="flex flex-wrap items-center gap-1">{p.severe_allergies ? <Badge tone="red" icon={AlertTriangle}>Allergy</Badge> : null}<span className="text-sm">{p.chronic || '—'}</span></div> },
            { key: 'last_visit', label: 'Last visit', render: (p) => fmtDate(p.last_visit) },
            { key: 'expires_at', label: 'Access until', render: (p) => p.emergency ? <Badge tone="red" icon={Siren}>{fmtDateTime(p.expires_at)}</Badge> : fmtDate(p.expires_at) },
          ]}
        />
      </div>
    </div>
  );
}
