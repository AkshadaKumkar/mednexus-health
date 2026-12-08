import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Siren } from 'lucide-react';
import { useFetch, fmtDateTime } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Badge } from '../../components/ui';

export default function DoctorConsents() {
  const { data, reload } = useFetch('/consents');
  const nav = useNavigate();
  useEffect(() => {
    window.addEventListener('mnx:consent', reload);
    return () => window.removeEventListener('mnx:consent', reload);
  }, [reload]);
  if (!data) return <PageLoader />;
  return (
    <div>
      <PageHeader title="Access Requests" subtitle="Status of every consent you have requested or used" icon={ShieldCheck} />
      <div className="card">
        <Table
          rows={data}
          onRowClick={(c) => c.effective_status === 'approved' && nav(`/doctor/patients/${c.patient_id}`)}
          empty={{ title: 'No access requests yet' }}
          columns={[
            { key: 'patient_name', label: 'Patient', render: (c) => <div><p className="font-semibold">{c.patient_name}</p><p className="font-mono text-xs text-slate-500">{c.health_id}</p></div> },
            { key: 'purpose', label: 'Purpose', render: (c) => (c.emergency ? <span className="flex items-center gap-1 text-rose-700"><Siren className="h-4 w-4" />{c.reason}</span> : c.purpose) },
            { key: 'requested_at', label: 'Requested', render: (c) => fmtDateTime(c.requested_at) },
            { key: 'expires_at', label: 'Expires', render: (c) => fmtDateTime(c.expires_at) },
            { key: 'status', label: 'Status', render: (c) => <div className="flex gap-1"><StatusBadge status={c.effective_status} />{c.emergency ? <Badge tone="red">break-glass</Badge> : null}</div> },
          ]}
        />
      </div>
    </div>
  );
}
