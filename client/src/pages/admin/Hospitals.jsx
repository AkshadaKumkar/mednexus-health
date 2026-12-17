import toast from 'react-hot-toast';
import { Building2, Check, Ban, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge } from '../../components/ui';

export default function AdminHospitals() {
  const { data, reload } = useFetch('/admin/hospitals');
  if (!data) return <PageLoader />;
  const setStatus = async (h, status) => {
    if (status !== 'approved' && !confirm(`${status === 'suspended' ? 'Suspend' : 'Reject'} ${h.name}? Its admin and doctors will lose access.`)) return;
    try {
      await api.patch(`/admin/hospitals/${h.id}`, { status });
      toast.success(`${h.name} ${status}`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <PageHeader title="Hospitals" subtitle="Verify and manage healthcare facilities on the network" icon={Building2} />
      <div className="card">
        <Table
          rows={data}
          empty={{ title: 'No hospitals registered', icon: Building2 }}
          columns={[
            { key: 'name', label: 'Hospital', render: (h) => <div><p className="font-semibold">{h.name}</p><p className="text-xs text-slate-500">{h.type} · {h.code} · Reg. {h.reg_no}{h.beds ? ` · ${h.beds} beds` : ''}</p></div> },
            { key: 'city', label: 'Location', render: (h) => `${h.city}${h.state ? `, ${h.state}` : ''}` },
            { key: 'admin_name', label: 'Administrator', render: (h) => <div><p>{h.admin_name || '—'}</p><p className="text-xs text-slate-500">{h.admin_email}</p></div> },
            { key: 'doctors', label: 'Doctors' },
            { key: 'encounters', label: 'Visits' },
            { key: 'created_at', label: 'Joined', render: (h) => fmtDate(h.created_at) },
            { key: 'status', label: 'Status', render: (h) => <StatusBadge status={h.status} /> },
            {
              key: 'actions', label: '', className: 'text-right', render: (h) => (
                <div className="flex justify-end gap-1">
                  {h.status === 'pending' && <><button className="btn-ghost btn-sm text-emerald-700" onClick={() => setStatus(h, 'approved')}><Check className="h-3.5 w-3.5" /> Approve</button><button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(h, 'rejected')}><Ban className="h-3.5 w-3.5" /> Reject</button></>}
                  {h.status === 'approved' && <button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(h, 'suspended')}><Ban className="h-3.5 w-3.5" /> Suspend</button>}
                  {['suspended', 'rejected'].includes(h.status) && <button className="btn-ghost btn-sm" onClick={() => setStatus(h, 'approved')}><RotateCcw className="h-3.5 w-3.5" /> Reinstate</button>}
                </div>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
