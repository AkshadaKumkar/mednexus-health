import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Stethoscope, LayoutDashboard, Hourglass, BadgeCheck } from 'lucide-react';
import { useFetch } from '../../lib/utils';
import { PageHeader, PageLoader, Table, Badge, Avatar, StatusBadge, Alert, Empty } from '../../components/ui';
import { ManageDoctorsModal } from './Doctors';

const DUTY_LABEL = { available: 'Available', on_duty: 'On duty', off_duty: 'Off duty' };
const DUTY_TONE = { available: 'blue', on_duty: 'teal', off_duty: 'slate' };

export default function HospitalDoctorDashboard() {
  const { data, error, loading, reload } = useFetch('/hospital/doctors-dashboard');
  const [manage, setManage] = useState(false);
  const list = data || [];

  if (loading && !data) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor Dashboard"
        subtitle="Open any doctor's dashboard to see pending and completed patients"
        icon={Activity}
        actions={<button className="btn-secondary" onClick={() => setManage(true)}><Stethoscope className="h-4 w-4" /> Manage doctors</button>}
      />

      {error && !data && <Alert tone="red" title="Could not load doctors">{error.message}</Alert>}

      <div className="card">
        {!loading && !error && list.length === 0 ? (
          <Empty
            title="No doctors at this hospital yet"
            text="Add a doctor from Manage doctors — their patient dashboard opens here."
            icon={Stethoscope}
            action={<button className="btn-primary" onClick={() => setManage(true)}><Stethoscope className="h-4 w-4" /> Add doctor</button>}
          />
        ) : (
          <Table
            rows={list}
            rowKey="id"
            columns={[
              {
                key: 'name', label: 'Doctor', render: (d) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={d.name} className="h-9 w-9 text-xs" />
                    <div>
                      <p className="font-semibold text-slate-900">Dr. {d.name}</p>
                      <p className="text-xs text-slate-500">{d.email}</p>
                    </div>
                  </div>
                ),
              },
              {
                key: 'specialization', label: 'Specialization', render: (d) => (
                  <div>
                    <p className="text-slate-800">{d.specialization}</p>
                    <p className="text-xs text-slate-500">{d.qualification} · {d.experience_years} yrs</p>
                  </div>
                ),
              },
              { key: 'duty_status', label: 'Duty', render: (d) => <Badge tone={DUTY_TONE[d.duty_status] || 'blue'}>{DUTY_LABEL[d.duty_status] || DUTY_LABEL.available}</Badge> },
              { key: 'pendingPatients', label: 'Pending', render: (d) => <Badge tone="amber" icon={Hourglass}>{d.pendingPatients}</Badge> },
              { key: 'completedPatients', label: 'Completed', render: (d) => <Badge tone="teal" icon={BadgeCheck}>{d.completedPatients}</Badge> },
              { key: 'totalPatients', label: 'Total patients', render: (d) => <span className="font-semibold text-slate-900">{d.totalPatients}</span> },
              { key: 'status', label: 'Status', render: (d) => <StatusBadge status={d.status} /> },
              {
                key: 'actions', label: '', className: 'text-right', render: (d) => (
                  <Link to={`/hospital/doctor-dashboard/${d.id}`} className="btn-primary btn-sm">
                    <LayoutDashboard className="h-3.5 w-3.5" /> Dashboard
                  </Link>
                ),
              },
            ]}
          />
        )}
      </div>
      {manage && <ManageDoctorsModal onClose={() => setManage(false)} onChanged={reload} />}
    </div>
  );
}
