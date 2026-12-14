import { useState } from 'react';
import toast from 'react-hot-toast';
import { Users, Search, Ban, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate, timeAgo, ROLE_LABEL } from '../../lib/utils';
import { PageHeader, PageLoader, Table, StatusBadge, Avatar, Tabs, Badge } from '../../components/ui';
import { useAuth } from '../../lib/auth';

const ROLES = [
  { id: '', label: 'All' },
  { id: 'patient', label: 'Patients' },
  { id: 'doctor', label: 'Doctors' },
  { id: 'hospital_admin', label: 'Hospital admins' },
  { id: 'lab', label: 'Labs' },
  { id: 'super_admin', label: 'Super admins' },
];

export default function AdminUsers() {
  const { user } = useAuth();
  const [role, setRole] = useState('');
  const [q, setQ] = useState('');
  const { data, reload } = useFetch(`/admin/users${role ? `?role=${role}` : ''}`);
  const setStatus = async (u, status) => {
    if (status === 'suspended' && !confirm(`Suspend ${u.name}? They will be signed out and blocked.`)) return;
    try {
      await api.patch(`/admin/users/${u.id}`, { status });
      toast.success(`${u.name} ${status === 'active' ? 'activated' : 'suspended'}`);
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const rows = (data || []).filter((u) => !q || `${u.name} ${u.email} ${u.health_id ?? ''} ${u.hospital_name ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Users" subtitle="All accounts across the MedNexus network" icon={Users} />
      <div className="card">
        <div className="px-4 pt-2"><Tabs value={role} onChange={setRole} tabs={ROLES} /></div>
        <div className="border-b border-slate-100 p-4">
          <div className="relative max-w-sm">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, email, Health ID, hospital…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {!data ? <PageLoader /> : (
          <Table
            rows={rows}
            empty={{ title: 'No users found', icon: Users }}
            columns={[
              { key: 'name', label: 'User', render: (u) => <div className="flex items-center gap-3"><Avatar name={u.name} className="h-9 w-9 text-xs" /><div><p className="font-semibold">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></div></div> },
              { key: 'role', label: 'Role', render: (u) => <Badge tone={{ patient: 'blue', doctor: 'teal', hospital_admin: 'violet', lab: 'green', super_admin: 'amber' }[u.role]}>{ROLE_LABEL[u.role]}</Badge> },
              { key: 'org', label: 'Health ID / Hospital', render: (u) => u.health_id ? <span className="font-mono text-xs">{u.health_id}</span> : u.lab_name || u.hospital_name || '—' },
              { key: 'created_at', label: 'Joined', render: (u) => fmtDate(u.created_at) },
              { key: 'last_login', label: 'Last active', render: (u) => (u.last_login ? timeAgo(u.last_login) : 'Never') },
              { key: 'status', label: 'Status', render: (u) => <StatusBadge status={u.status} /> },
              {
                key: 'actions', label: '', className: 'text-right', render: (u) => u.id !== user.id && (
                  u.status === 'suspended'
                    ? <button className="btn-ghost btn-sm" onClick={() => setStatus(u, 'active')}><RotateCcw className="h-3.5 w-3.5" /> Activate</button>
                    : u.status === 'active' && <button className="btn-ghost btn-sm text-rose-600" onClick={() => setStatus(u, 'suspended')}><Ban className="h-3.5 w-3.5" /> Suspend</button>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
