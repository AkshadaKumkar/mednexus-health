import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import {
  Activity, Users, Hourglass, ClipboardList, CalendarClock, Siren, ScanLine, ArrowRight, Stethoscope,
  BadgeCheck, Mail, Phone, Award, Clock,
} from 'lucide-react';
import { useFetch, fmtDate, timeAgo } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Badge, Empty, Avatar, Alert, StatusBadge } from '../../components/ui';

const DUTY_LABEL = { available: 'Available', on_duty: 'On duty', off_duty: 'Off duty' };

export default function HospitalDoctorDashboard() {
  const { data: doctors, loading: loadingDoctors } = useFetch('/hospital/doctors');
  const [doctorId, setDoctorId] = useState('');
  const list = doctors || [];

  useEffect(() => {
    if (doctorId || !list.length) return;
    const firstActive = list.find((d) => d.status === 'active');
    setDoctorId(String((firstActive || list[0]).id));
  }, [list, doctorId]);

  const { data, error, loading } = useFetch(doctorId ? `/hospital/doctors/${doctorId}/dashboard` : null);

  if (loadingDoctors && !doctors) return <PageLoader />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Doctor Dashboard"
        subtitle="Open any doctor's workspace — consultations, appointments and patient activity inside your hospital"
        icon={Activity}
        actions={<Link to="/hospital/doctors" className="btn-secondary"><Stethoscope className="h-4 w-4" /> Manage doctors</Link>}
      />

      <div className="card p-5">
        {list.length === 0 ? (
          <Empty
            title="No doctors at this hospital yet"
            text="Add a doctor from the Doctors page — they can then sign in with the credentials you share."
            icon={Stethoscope}
            action={<Link to="/hospital/doctors" className="btn-primary"><Stethoscope className="h-4 w-4" /> Add doctor</Link>}
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <label className="block">
                <span className="label">Select doctor</span>
                <select className="input" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  {list.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.name} — {d.specialization} ({d.status})
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-slate-500 md:max-w-xs md:text-right">
                Showing live data for the selected doctor. Doctors sign in with their own account to edit records.
              </p>
            </div>
            {doctors?.length > 0 && (() => {
              const d = list.find((x) => String(x.id) === String(doctorId));
              if (!d) return null;
              return (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-sm">
                  <span className="font-semibold text-slate-800">Selected:</span>
                  <span className="font-semibold text-blue-700">Dr. {d.name}</span>
                  <StatusBadge status={d.status} />
                  <Badge tone={d.duty_status === 'on_duty' ? 'blue' : 'slate'}>{DUTY_LABEL[d.duty_status] || DUTY_LABEL.available}</Badge>
                  <span className="text-slate-500">{d.specialization} · {d.encounters} visits</span>
                </div>
              );
            })()}
          </>
        )}
      </div>

      {list.length > 0 && error && <Alert tone="red" title="Could not load doctor dashboard">{error.message}</Alert>}
      {list.length > 0 && !error && !data && loading && <PageLoader />}
      {list.length > 0 && data && <DoctorWorkspace data={data} loading={loading} />}
    </div>
  );
}

function DoctorWorkspace({ data, loading }) {
  const { doctor, stats } = data;
  return (
    <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 bg-blue-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar name={doctor.name} className="h-14 w-14 text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">Dr. {doctor.name}</h2>
                <StatusBadge status={doctor.status} />
                <Badge tone="blue">{DUTY_LABEL[doctor.duty_status] || DUTY_LABEL.available}</Badge>
              </div>
              <p className="mt-0.5 text-sm text-slate-600">{doctor.specialization} · {doctor.qualification} · {doctor.experience_years} yrs experience</p>
              <p className="text-xs text-slate-500">{doctor.hospital?.name}{doctor.hospital?.city ? `, ${doctor.hospital.city}` : ''}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-blue-600" /> {doctor.email}</span>
            {doctor.phone && <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-blue-600" /> {doctor.phone}</span>}
            <span className="flex items-center gap-1.5"><Award className="h-3.5 w-3.5 text-blue-600" /> {doctor.license_no}</span>
            <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-blue-600" /> {doctor.last_login ? `Active ${timeAgo(doctor.last_login)}` : 'Not signed in yet'}</span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Stat label="Active patients" value={stats.activePatients} icon={Users} tone="sky" />
        <Stat label="Pending consent" value={stats.pendingRequests} icon={Hourglass} tone="amber" />
        <Stat label="Visits this month" value={stats.encountersThisMonth} icon={ClipboardList} tone="teal" />
        <Stat label="Today's appointments" value={stats.todayAppointments} icon={CalendarClock} tone="violet" />
        <Stat label="Emergency accesses" value={stats.emergencyAccesses} icon={Siren} tone="rose" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Consultations — last 12 months</h3>
            <Badge tone="blue">{stats.assignedPatients ?? 0} assigned · {stats.pendingTests ?? 0} pending tests</Badge>
          </div>
          {data.activity.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={data.activity} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis allowDecimals={false} fontSize={11} />
                <Tooltip cursor={{ fill: '#eff6ff' }} />
                <Bar dataKey="visits" fill="#4fc3f7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <Empty title="No consultations yet" text="Visits recorded by this doctor will appear here." />}
        </div>

        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Upcoming appointments</h3>
            <Link to="/hospital/appointments" className="text-sm font-semibold text-blue-700 hover:underline">All</Link>
          </div>
          {data.appointments.length ? data.appointments.map((a) => (
            <Link key={a.id} to={a.health_id ? `/hospital/scan?q=${encodeURIComponent(a.health_id)}` : '/hospital/appointments'} className="flex w-full items-center gap-3 border-t border-slate-100 py-3 text-left first:border-0 hover:bg-slate-50">
              <Avatar name={a.patient_name} className="h-9 w-9 text-xs" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-800">{a.patient_name || 'Patient'}</p>
                <p className="truncate text-xs text-slate-500">{a.reason}</p>
              </div>
              <div className="text-right text-xs"><p className="font-semibold text-slate-700">{a.time}</p><p className="text-slate-500">{fmtDate(a.date)}</p></div>
            </Link>
          )) : <p className="text-sm text-slate-500">No upcoming confirmed appointments.</p>}
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Recent consultations</h3>
          <Link to="/hospital/scan" className="flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline"><ScanLine className="h-4 w-4" /> Scan &amp; assign</Link>
        </div>
        {data.recentEncounters.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.recentEncounters.map((e) => (
              <Link key={e.id} to={e.health_id ? `/hospital/scan?q=${encodeURIComponent(e.health_id)}` : '/hospital/patients'} className="rounded-xl border border-slate-200 p-4 transition hover:border-blue-200 hover:shadow-md">
                <div className="flex items-center justify-between"><Badge tone={e.type === 'Emergency' ? 'red' : 'blue'}>{e.type}</Badge><span className="text-xs text-slate-500">{fmtDate(e.date)}</span></div>
                <p className="mt-2 font-semibold text-slate-800">{e.patient_name || 'Patient'}</p>
                <p className="text-sm text-slate-500">{e.diagnosis || 'Consultation'}</p>
                {e.health_id && <p className="mt-1 font-mono text-xs text-blue-700">{e.health_id}</p>}
              </Link>
            ))}
          </div>
        ) : <Empty title="No consultations recorded" icon={BadgeCheck} />}
        <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Hospital admins can view this workspace for oversight. Clinical editing stays with the doctor&apos;s own sign-in.
        </div>
      </div>
    </div>
  );
}
