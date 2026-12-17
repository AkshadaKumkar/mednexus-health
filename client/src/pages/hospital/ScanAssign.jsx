import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ScanLine, Search, Camera, Fingerprint, Droplet, Siren, UserPlus, Link2, Send, History, Users, Eye, CheckCircle2, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Badge, Modal, Field, Spinner, Table } from '../../components/ui';
import QRScanner from '../../components/QRScanner';

export default function HospitalScan() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [camera, setCamera] = useState(false);
  const [patient, setPatient] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const [filter, setFilter] = useState('');
  const { data: doctors } = useFetch('/hospital/doctors');
  const { data: patients, reload: reloadPatients } = useFetch('/hospital/patients');
  const allDoctors = doctors || [];

  const lookup = useCallback(async (value) => {
    const v = (value ?? '').trim();
    if (!v) return;
    setBusy(true);
    try {
      const r = await api.get(`/hospital/scan?q=${encodeURIComponent(v)}`);
      setPatient({ ...r, _scanned: true });
      reloadPatients();
    } catch (e) {
      setPatient(null);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }, [reloadPatients]);

  useEffect(() => {
    const initial = params.get('q');
    if (initial) lookup(initial);
  }, [params, lookup]);

  useEffect(() => {
    setQ(params.get('q') || '');
  }, [params]);

  const onScan = useCallback((text) => {
    setCamera(false);
    setQ(text);
    setParams({ q: text });
  }, [setParams]);

  const rows = useMemo(() => {
    const list = patients || [];
    const merged = list.map((p) => ({ ...p, _scanned: false }));
    if (patient) {
      const scanRow = {
        ...patient,
        assigned_doctors: (patient.assigned_to || []).map((a) => ({ doctor_id: a.doctor_id, name: a.name, specialization: a.specialization, created_at: a.created_at })),
        last_visit: patient.last_visit_here ?? null,
        _scanned: true,
      };
      const idx = merged.findIndex((p) => p.id === patient.id);
      if (idx >= 0) merged[idx] = scanRow;
      else merged.unshift(scanRow);
    }
    const f = filter.trim().toLowerCase();
    if (!f) return merged;
    return merged.filter((p) => [p.name, p.health_id, p.phone].filter(Boolean).some((v) => String(v).toLowerCase().includes(f)));
  }, [patients, patient, filter]);

  const refreshAfterAssign = (p) => {
    reloadPatients();
    if (patient?.id === p.id) lookup(p.health_id);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Scan & Assign" subtitle="Scan a health card, assign a doctor, or register an emergency patient" icon={ScanLine}
        actions={<button className="btn-danger" onClick={() => setModal('emergency')}><Siren className="h-4 w-4" /> Emergency entry</button>} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card space-y-4 p-5 sm:p-6 lg:col-span-2">
          <form onSubmit={(e) => { e.preventDefault(); setParams({ q }); }} className="space-y-3">
            <Field label="Health ID or card QR link">
              <div className="relative">
                <Fingerprint className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input className="input pl-9 font-mono uppercase" placeholder="MNX-XXXX-XXXX-XXXX" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </Field>
            <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner className="h-4 w-4 text-white" /> : <Search className="h-4 w-4" />} Scan card</button>
          </form>
          <div className="relative py-1 text-center text-xs text-slate-400"><span className="bg-white px-2">or</span><div className="absolute inset-x-0 top-1/2 -z-10 border-t border-slate-200" /></div>
          {camera ? (
            <div className="space-y-3">
              <QRScanner onResult={onScan} />
              <button className="btn-secondary w-full" onClick={() => setCamera(false)}>Stop camera</button>
            </div>
          ) : (
            <button className="btn-secondary w-full" onClick={() => setCamera(true)}><Camera className="h-4 w-4" /> Scan QR with camera</button>
          )}
          <p className="text-xs text-slate-500">The QR contains only the Patient ID. Front-desk staff see identity details, never clinical records — those stay behind patient consent.</p>
        </div>

        <div className="lg:col-span-3">
          {!patient ? (
            <div className="card flex h-full min-h-72 flex-col items-center justify-center p-8 text-center text-slate-500">
              <ScanLine className="h-12 w-12 text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">No patient selected</p>
              <p className="text-sm">Scan a health card, enter a Health ID or pick a patient from the list below to assign a doctor or open their full record — history, visits, labs and documents.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="flex items-center gap-4 bg-blue-50 p-5 sm:p-6">
                {patient.photo ? <img src={patient.photo} alt={patient.name} className="h-14 w-14 rounded-full object-cover ring-4 ring-white" /> : <Avatar name={patient.name} className="h-14 w-14 text-lg ring-4 ring-white" />}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xl font-bold text-slate-900">{patient.name}</p>
                    {patient.incomplete && <Badge tone="amber">Incomplete record</Badge>}
                    {patient.emergency && <Badge tone="red">Emergency</Badge>}
                  </div>
                  <p className="font-mono text-sm text-blue-700">{patient.health_id}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                    <span>{patient.age || '—'} yrs · {patient.gender || '—'}</span>
                    <span className="flex items-center gap-1"><Droplet className="h-3.5 w-3.5 text-rose-500" />{patient.blood_group || '—'}</span>
                    {patient.phone && <span>{patient.phone}</span>}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-5 sm:p-6">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs text-slate-500">Last visit here</p><p className="font-semibold text-slate-800">{patient.last_visit_here ? fmtDate(patient.last_visit_here) : 'First visit'}</p></div>
                  <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs text-slate-500">Pending tests</p><p className="font-semibold text-slate-800">{patient.pending_tests ?? 0}</p></div>
                  <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs text-slate-500">Assigned doctors</p><p className="font-semibold text-slate-800">{patient.assigned_to?.length ?? 0}</p></div>
                </div>
                {patient.incomplete && (
                  <Alert tone="amber" icon={Siren} title="Temporary emergency record">
                    {patient.linked_to ? 'This record has been linked to the patient’s full profile.' : 'Complete the profile later or link it to an existing patient to avoid duplicates.'}
                  </Alert>
                )}
                {patient.assigned_to?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-800">Assigned to</p>
                    {patient.assigned_to.map((a) => (
                      <div key={a.doctor_id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm">
                        <span className="font-semibold text-slate-800">Dr. {a.name} <span className="font-normal text-slate-500">· {a.specialization}</span></span>
                        <span className="text-xs text-slate-400">{fmtDate(a.created_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="mb-2 text-sm font-semibold text-slate-800">Assign a doctor</p>
                  {allDoctors.length === 0 ? (
                    <p className="text-sm text-slate-500">No doctors at this hospital yet. Add a doctor from the Doctors page first.</p>
                  ) : (
                    <AssignForm patient={patient} doctors={allDoctors} onAssigned={() => refreshAfterAssign(patient)} />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/hospital/patients/${patient.id}`} className="btn-primary"><FileText className="h-4 w-4" /> Open full record</Link>
                  {patient.incomplete && !patient.linked_to && (
                    <button className="btn-secondary" onClick={() => setModal('link')}><Link2 className="h-4 w-4" /> Link to existing patient</button>
                  )}
                  <button className="btn-ghost" onClick={() => setModal('emergency')}><Siren className="h-4 w-4" /> New emergency patient</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-slate-900"><Users className="h-5 w-5 text-blue-600" /> Patient list</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {patient ? <>Scanned card <span className="font-semibold text-blue-700">{patient.name}</span> is shown first in the list.</> : 'Patients registered or served at this hospital — scan a card to bring that patient to the top.'}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search name, Health ID or phone" value={filter} onChange={(e) => setFilter(e.target.value)} />
          </div>
        </div>
        <Table
          rows={rows}
          rowKey="id"
          empty={{ title: 'No patients found', text: filter ? 'No patient matches your search.' : 'Patients you register or scan will appear here.' }}
          columns={[
            {
              key: 'name', label: 'Patient', render: (p) => (
                <div className="flex items-center gap-3">
                  {p.photo ? <img src={p.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : <Avatar name={p.name} className="h-9 w-9 text-xs" />}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-slate-900">{p.name || '—'}</p>
                      {p._scanned && <Badge tone="blue" icon={CheckCircle2}>Scanned</Badge>}
                      {p.incomplete && <Badge tone="amber">Incomplete</Badge>}
                      {p.emergency && <Badge tone="red">Emergency</Badge>}
                    </div>
                    <p className="font-mono text-xs text-blue-700">{p.health_id}</p>
                  </div>
                </div>
              ),
            },
            {
              key: 'details', label: 'Age / Sex', render: (p) => (
                <div className="text-sm">
                  <p className="text-slate-700">{p.age ?? '—'} yrs · {p.gender || '—'}</p>
                  <p className="text-xs text-slate-500">{p.blood_group || 'Blood group —'}</p>
                </div>
              ),
            },
            { key: 'phone', label: 'Phone', render: (p) => p.phone || '—' },
            {
              key: 'assigned', label: 'Assigned doctors', render: (p) => (
                p.assigned_doctors?.length ? (
                  <div className="flex flex-wrap gap-1">
                    {p.assigned_doctors.map((a) => <Badge key={a.doctor_id} tone="blue">Dr. {a.name}</Badge>)}
                  </div>
                ) : <span className="text-xs text-slate-500">Not assigned</span>
              ),
            },
            {
              key: 'actions', label: '', className: 'text-right', render: (p) => (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {allDoctors.length > 0 && <RowAssign patient={p} doctors={allDoctors} onAssigned={() => refreshAfterAssign(p)} />}
                  <Link to={`/hospital/patients/${p.id}`} className="btn-secondary btn-sm"><Eye className="h-3.5 w-3.5" /> View record</Link>
                </div>
              ),
            },
          ]}
        />
      </div>

      <EmergencyModal open={modal === 'emergency'} onClose={() => setModal(null)} onCreated={(healthId) => { setModal(null); setQ(healthId); setParams({ q: healthId }); }} />
      <LinkModal patient={modal === 'link' ? patient : null} onClose={() => setModal(null)} onLinked={(healthId) => { setModal(null); setQ(healthId); setParams({ q: healthId }); }} />
    </div>
  );
}

function doctorLabel(d) {
  const duty = d.duty_status === 'on_duty' ? 'on duty' : d.duty_status === 'off_duty' ? 'off duty' : 'available';
  const status = d.status && d.status !== 'active' ? ` · ${d.status}` : '';
  return `Dr. ${d.name} — ${d.specialization} (${duty}${status})`;
}

function AssignForm({ patient, doctors, onAssigned }) {
  const [doctorId, setDoctorId] = useState('');
  const [busy, setBusy] = useState(false);
  const available = doctors.find((d) => d.status === 'active');
  const chosen = doctorId || available?.id || '';
  const submit = async (e) => {
    e.preventDefault();
    if (!chosen) return toast.error('Select an active doctor first');
    setBusy(true);
    try {
      const r = await api.post('/hospital/assign', { q: patient.health_id, doctor_id: Number(chosen) });
      toast.success(r.already ? 'Already assigned to this doctor' : `Assigned to Dr. ${r.doctor.name}`);
      onAssigned();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
      <select className="input" value={chosen} onChange={(e) => setDoctorId(e.target.value)}>
        {!available && <option value="">Select an active doctor…</option>}
        {doctors.map((d) => <option key={d.id} value={d.id} disabled={d.status !== 'active'}>{doctorLabel(d)}</option>)}
      </select>
      <button className="btn-primary shrink-0" disabled={busy || !chosen}><Send className="h-4 w-4" /> {busy ? 'Assigning…' : 'Assign'}</button>
    </form>
  );
}

function RowAssign({ patient, doctors, onAssigned }) {
  const [doctorId, setDoctorId] = useState('');
  const [busy, setBusy] = useState(false);
  const available = doctors.find((d) => d.status === 'active');
  const submit = async () => {
    const chosen = doctorId || available?.id;
    if (!chosen) return toast.error('No active doctor available');
    setBusy(true);
    try {
      const r = await api.post('/hospital/assign', { q: patient.health_id, doctor_id: Number(chosen) });
      toast.success(r.already ? `Already assigned to Dr. ${r.doctor.name}` : `${patient.name} assigned to Dr. ${r.doctor.name}`);
      setDoctorId('');
      onAssigned();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center gap-1.5">
      <select
        className="input w-36 py-1.5 text-xs"
        aria-label={`Assign doctor to ${patient.name}`}
        value={doctorId}
        onChange={(e) => setDoctorId(e.target.value)}
      >
        <option value="">{available ? 'Choose doctor…' : 'No active doctor'}</option>
        {doctors.map((d) => <option key={d.id} value={d.id} disabled={d.status !== 'active'}>Dr. {d.name} ({d.specialization}{d.status !== 'active' ? ` · ${d.status}` : ''})</option>)}
      </select>
      <button type="button" className="btn-primary btn-sm" disabled={busy || (!doctorId && !available)} onClick={submit}>
        {busy ? '…' : 'Assign'}
      </button>
    </div>
  );
}

function EmergencyModal({ open, onClose, onCreated }) {
  const [f, setF] = useState({ gender: 'Male', blood_group: '' });
  const [busy, setBusy] = useState(false);
  const b = (k, extra = {}) => ({ className: 'input', value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/hospital/patients/emergency', f);
      toast.success(`Temporary health ID ${r.health_id} created`);
      onCreated(r.health_id);
      setF({ gender: 'Male', blood_group: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Emergency patient entry">
      <form onSubmit={submit} className="space-y-4">
        <Alert tone="red" icon={Siren} title="Record is created immediately">Only a name and phone number are required. The record is marked incomplete until the profile is completed or linked to an existing patient.</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name (as known)" className="sm:col-span-2"><input required {...b('name')} placeholder="Unidentified male, approx. 45" /></Field>
          <Field label="Phone"><input required {...b('phone')} placeholder="+91 98xxxxxxxx" /></Field>
          <Field label="Gender"><select {...b('gender')}><option>Male</option><option>Female</option><option>Other</option><option>Unknown</option></select></Field>
          <Field label="Blood group (if known)"><select {...b('blood_group')}>{['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((x) => <option key={x} value={x}>{x || 'Unknown'}</option>)}</select></Field>
        </div>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={busy}><UserPlus className="h-4 w-4" /> {busy ? 'Creating…' : 'Create record & issue ID'}</button></div>
      </form>
    </Modal>
  );
}

function LinkModal({ patient, onClose, onLinked }) {
  const [healthId, setHealthId] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/hospital/patients/${patient.id}/link`, { health_id: healthId });
      toast.success('Record linked — assignments moved to the full profile');
      onLinked(healthId);
      setHealthId('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!patient} onClose={onClose} title="Link to existing patient" size="sm">
      {patient && (
        <form onSubmit={submit} className="space-y-4">
          <Alert tone="amber" icon={History}>Visits and assignments from {patient.name} ({patient.health_id}) will move to the full profile so no duplicates remain.</Alert>
          <Field label="Existing patient's Health ID"><input required className="input font-mono uppercase" value={healthId} onChange={(e) => setHealthId(e.target.value.toUpperCase())} placeholder="MNX-1234-5678-9012" /></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}><Link2 className="h-4 w-4" /> {busy ? 'Linking…' : 'Link record'}</button></div>
        </form>
      )}
    </Modal>
  );
}
