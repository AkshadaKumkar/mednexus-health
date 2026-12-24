import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FlaskConical, ScanLine, Upload, Users, FileText, ArrowRight, ClipboardList, Save, Play } from 'lucide-react';
import { useFetch, timeAgo, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Stat, Table, Badge, StatusBadge } from '../../components/ui';
import { api, openBlob } from '../../lib/api';

const LAB_SERVICES = ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'];

export default function LabDashboard() {
  const { data, reload } = useFetch('/lab/me');
  const { data: queue, reload: reloadQueue } = useFetch('/lab/requests');
  const [services, setServices] = useState(null);
  const [saving, setSaving] = useState(false);
  const nav = useNavigate();

  useEffect(() => {
    if (data) setServices(data.lab.services?.length ? data.lab.services : LAB_SERVICES);
  }, [data]);

  if (!data || !services) return <PageLoader />;
  const { lab, stats, recent } = data;
  const open = (queue?.requests || []).filter((r) => r.can_start || (r.mine && r.status === 'in_progress'));

  const saveServices = async () => {
    if (!services.length) return toast.error('Enable at least one service');
    setSaving(true);
    try {
      await api.patch('/lab/services', { services });
      toast.success('Services updated');
      reload();
      reloadQueue();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const start = async (r) => {
    try {
      await api.post(`/lab/requests/${r.id}/start`);
      toast.success('Test started');
      nav(`/lab/upload?q=${encodeURIComponent(r.health_id)}&request=${r.id}&test_type=${encodeURIComponent(r.test_type)}`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={lab.name} subtitle={`${lab.type} · ${lab.city}, ${lab.state} · Code ${lab.code}`} icon={FlaskConical}
        actions={
          <>
            <Link to="/lab/scan" className="btn-secondary"><ScanLine className="h-4 w-4" /> Scan patient card</Link>
            <Link to="/lab/upload" className="btn-primary"><Upload className="h-4 w-4" /> Upload report</Link>
          </>
        } />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Open test requests" value={stats.open_requests ?? 0} icon={ClipboardList} tone="amber" />
        <Stat label="Reports uploaded" value={stats.reports} icon={FileText} tone="teal" />
        <Stat label="Patients served" value={stats.patients} icon={Users} tone="sky" />
        <Stat label="This month" value={stats.this_month} icon={Upload} tone="violet" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900">Test requests</h3>
            <Link to="/lab/requests" className="flex items-center gap-1 text-sm font-semibold text-sky-600 hover:underline">Requested Tests <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <Table
            rows={open}
            empty={{ title: 'No open requests', text: 'When a doctor orders a test you offer, it appears here after you enable the service.' }}
            columns={[
              { key: 'patient_name', label: 'Patient', render: (t) => <div><p className="font-semibold">{t.patient_name || '—'}</p><p className="font-mono text-xs text-slate-500">{t.health_id}</p></div> },
              { key: 'test_type', label: 'Test', render: (t) => <div><p>{t.test_type}</p><p className="text-xs text-slate-500">{t.doctor_name ? `Dr. ${t.doctor_name}` : ''}</p></div> },
              { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.status} /> },
              { key: 'created_at', label: 'Ordered', render: (t) => fmtDate(t.created_at) },
              {
                key: 'action', label: '', className: 'text-right', render: (t) => (
                  t.can_start
                    ? <button className="btn-ghost btn-sm text-sky-700" onClick={() => start(t)}><Play className="h-3.5 w-3.5" /> Start</button>
                    : <Link className="btn-ghost btn-sm text-teal-700" to={`/lab/upload?q=${encodeURIComponent(t.health_id)}&request=${t.id}&test_type=${encodeURIComponent(t.test_type)}`}><Upload className="h-3.5 w-3.5" /> Upload</Link>
                ),
              },
            ]}
          />
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-slate-900">Lab profile & services</h3>
          <div className="mt-3 space-y-1 text-sm text-slate-600">
            <p>Code <span className="font-mono font-semibold text-slate-800">{lab.code}</span></p>
            <p>License <span className="font-mono text-slate-800">{lab.license_no}</span></p>
            <p>{lab.phone}</p>
            <p>{lab.email}</p>
          </div>
          <p className="mt-4 mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">Enabled services</p>
          <div className="flex flex-wrap gap-2">
            {LAB_SERVICES.map((s) => {
              const on = services.includes(s);
              return (
                <button key={s} type="button" onClick={() => setServices(on ? services.filter((x) => x !== s) : [...services, s])} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? 'border-teal-500 bg-teal-50 text-teal-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                  {s}
                </button>
              );
            })}
          </div>
          <button className="btn-primary mt-4 w-full" onClick={saveServices} disabled={saving}><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save services'}</button>
          <p className="mt-2 text-xs text-slate-500">Only enabled services can be started. Your dashboard and requests list follow this filter.</p>
        </div>
      </div>
      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Recent uploads</h3>
          <Link to="/lab/reports" className="flex items-center gap-1 text-sm font-semibold text-sky-600 hover:underline">View all <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <Table
          rows={recent}
          empty={{ title: 'No reports uploaded yet', text: 'Scan a patient card and upload the first lab report — it appears instantly on the patient\u2019s profile.', action: <Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link> }}
          columns={[
            { key: 'title', label: 'Report', render: (d) => (
              <button className="text-left font-semibold text-sky-700 hover:underline" onClick={() => openBlob(`/documents/${d.id}`, d.title)}>
                {d.title}
                <span className="block text-xs font-normal text-slate-500">{d.patient_name} · <span className="font-mono">{d.health_id}</span></span>
              </button>
            ) },
            { key: 'doc_date', label: 'Report date', render: (d) => d.doc_date ?? '—' },
            { key: 'created_at', label: 'Uploaded', render: (d) => <Badge tone="green">{timeAgo(d.created_at)}</Badge> },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500">Reports are encrypted at rest (AES-256-GCM), stamped as verified by {lab.name}, and recorded in the tamper-evident audit ledger. You can open only the reports your lab uploaded.</p>
    </div>
  );
}
