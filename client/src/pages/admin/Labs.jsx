import toast from 'react-hot-toast';
import { FlaskConical, Check, Ban, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Badge } from '../../components/ui';

export default function AdminLabs() {
  const { data, reload } = useFetch('/admin/labs');
  if (!data) return <PageLoader />;
  const setStatus = async (l, status) => {
    if (status !== 'approved' && !confirm(`${status === 'suspended' ? 'Suspend' : 'Reject'} ${l.name}? Its staff will lose access.`)) return;
    try {
      await api.patch(`/admin/labs/${l.id}`, { status });
      toast.success(`${l.name} ${status}`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <PageHeader title="Laboratories" subtitle="Verify and manage diagnostic labs on the network" icon={FlaskConical} />
      <div className="card">
        <Table
          rows={data}
          empty={{ title: 'No laboratories registered', icon: FlaskConical }}
          columns={[
            { key: 'name', label: 'Laboratory', render: (l) => <div><p className="font-semibold">{l.name}</p><p className="text-xs text-slate-500">{l.type} · {l.code} · Lic. {l.license_no}</p></div> },
            { key: 'city', label: 'Location', render: (l) => `${l.city}${l.state ? `, ${l.state}` : ''}` },
            { key: 'admin_name', label: 'Administrator', render: (l) => <div><p>{l.admin_name || '—'}</p><p className="text-xs text-slate-500">{l.admin_email}</p></div> },
            { key: 'services', label: 'Services', render: (l) => <div className="flex max-w-48 flex-wrap gap-1">{l.services?.length ? l.services.map((s) => <Badge key={s} tone="teal">{s}</Badge>) : <span className="text-xs text-slate-400">None selected</span>}</div> },
            { key: 'requests', label: 'Tests', render: (l) => <div><p>{l.requests}</p>{l.pending_requests > 0 && <p className="text-xs font-semibold text-amber-600">{l.pending_requests} pending</p>}</div> },
            { key: 'created_at', label: 'Joined', render: (l) => fmtDate(l.created_at) },
            { key: 'status', label: 'Status', render: (l) => <StatusBadge status={l.status} /> },
            {
              key: 'actions', label: '', className: 'text-right', render: (l) => (
                <div className="flex justify-end gap-1">
                  {l.status === 'pending' && <><button className="btn-ghost btn-sm text-emerald-700" onClick={() => setStatus(l, 'approved')}><Check className="h-3.5 w-3.5" /> Approve</button><button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(l, 'rejected')}><Ban className="h-3.5 w-3.5" /> Reject</button></>}
                  {['active', 'approved'].includes(l.status) && <button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(l, 'suspended')}><Ban className="h-3.5 w-3.5" /> Suspend</button>}
                  {['suspended', 'rejected'].includes(l.status) && <button className="btn-ghost btn-sm" onClick={() => setStatus(l, 'approved')}><RotateCcw className="h-3.5 w-3.5" /> Reinstate</button>}
                </div>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}