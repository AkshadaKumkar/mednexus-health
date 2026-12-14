import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ScanLine, Search, Camera, Fingerprint, Droplet, Siren, UserPlus, Link2, Send, History } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Badge, Modal, Field, Spinner } from '../../components/ui';
import QRScanner from '../../components/QRScanner';

export default function HospitalScan() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [camera, setCamera] = useState(false);
  const [patient, setPatient] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const { data: doctors } = useFetch('/hospital/doctors');
  const activeDoctors = (doctors || []).filter((d) => d.status === 'active');

  const lookup = useCallback(async (value) => {
    const v = (value ?? '').trim();
    if (!v) return;
    setBusy(true);
    try {
      setPatient(await api.get(`/hospital/scan?q=${encodeURIComponent(v)}`));
    } catch (e) {
      setPatient(null);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initial = params.get('q');
    if (initial) lookup(initial);
  }, [params, lookup]);

  const onScan = useCallback((text) => {
    setCamera(false);
    setQ(text);
    setParams({ q: text });
  }, [setParams]);

  return (
    <div>
      <PageHeader title="Scan & Assign" subtitle="Scan a health card, assign a doctor, or register an emergency patient" icon={ScanLine}
        actions={<button className="btn-danger" onClick={() => setModal('emergency')}><Siren className="h-4 w-4" /> Emergency entry</button>} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card space-y-4 p-6 lg:col-span-2">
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
              <p className="text-sm">Scan a health card or enter a Health ID to view identity details and assign a doctor.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="flex items-center gap-4 bg-gradient-to-r from-sky-50 to-teal-50 p-6">
                {patient.photo ? <img src={patient.photo} alt={patient.name} className="h-14 w-14 rounded-full object-cover ring-4 ring-white" /> : <Avatar name={patient.name} className="h-14 w-14 text-lg" />}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xl font-bold text-slate-900">{patient.name}</p>
                    {patient.incomplete && <Badge tone="amber">Incomplete record</Badge>}
                    {patient.emergency && <Badge tone="red">Emergency</Badge>}
                  </div>
                  <p className="font-mono text-sm text-sky-700">{patient.health_id}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-600">
                    <span>{patient.age || '—'} yrs · {patient.gender || '—'}</span>
                    <span className="flex items-center gap-1"><Droplet className="h-3.5 w-3.5 text-rose-500" />{patient.blood_group || '—'}</span>
                    {patient.phone && <span>{patient.phone}</span>}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-6">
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
                  {activeDoctors.length === 0 ? (
                    <p className="text-sm text-slate-500">No active doctors at this hospital yet.</p>
                  ) : (
                    <AssignForm patient={patient} doctors={activeDoctors} onAssigned={() => lookup(patient.health_id)} />
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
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
      <EmergencyModal open={modal === 'emergency'} onClose={() => setModal(null)} onCreated={(healthId) => { setModal(null); setQ(healthId); setParams({ q: healthId }); }} />
      <LinkModal patient={modal === 'link' ? patient : null} onClose={() => setModal(null)} onLinked={(healthId) => { setModal(null); setQ(healthId); setParams({ q: healthId }); }} />
    </div>
  );
}

function AssignForm({ patient, doctors, onAssigned }) {
  const [doctorId, setDoctorId] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = doctorId || doctors[0]?.id;
  const submit = async (e) => {
    e.preventDefault();
    if (!chosen) return;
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
        {doctors.map((d) => <option key={d.id} value={d.id}>Dr. {d.name} — {d.specialization} ({d.duty_status === 'on_duty' ? 'on duty' : d.duty_status === 'off_duty' ? 'off duty' : 'available'})</option>)}
      </select>
      <button className="btn-primary shrink-0" disabled={busy}><Send className="h-4 w-4" /> {busy ? 'Assigning…' : 'Assign'}</button>
    </form>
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