import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowLeft, FilePlus2, Plus, Trash2, AlertTriangle, ShieldAlert, CheckCircle2, Bot, X, LogOut } from 'lucide-react';
import { api } from '../../lib/api';
import { today } from '../../lib/utils';
import { Modal, Field, Alert, Spinner } from '../../components/ui';
import PatientChart from '../../components/PatientChart';
import ChatPanel from '../../components/ChatPanel';

export default function DoctorPatientView() {
  const { id } = useParams();
  const [encounter, setEncounter] = useState(false);
  const [copilot, setCopilot] = useState(false);
  const [key, setKey] = useState(0);

  return (
    <div className="space-y-4">
      <Link to="/doctor/patients" className="no-print inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> My patients</Link>
      <PatientChart
        key={key}
        patientId={id}
        role="doctor"
        headerActions={(rec) => (
          <>
            <button className="btn btn-sm bg-blue-600 text-white hover:bg-blue-700" onClick={() => setCopilot(true)}><Bot className="h-3.5 w-3.5" /> Copilot</button>
            <button className="btn-primary btn-sm" onClick={() => setEncounter(true)}><FilePlus2 className="h-3.5 w-3.5" /> New visit</button>
            {rec.access.mode === 'consent' && <ReleaseButton patientId={id} />}
          </>
        )}
      />
      {encounter && <EncounterModal patientId={id} onClose={() => setEncounter(false)} onSaved={() => { setEncounter(false); setKey((k) => k + 1); }} />}
      {copilot && (
        <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col bg-white shadow-2xl">
          <button className="absolute top-3 right-3 z-10 rounded-lg p-1.5 text-slate-500 hover:bg-white" onClick={() => setCopilot(false)} aria-label="Close copilot"><X className="h-5 w-5" /></button>
          <ChatPanel
            className="h-full rounded-none border-0"
            endpoint={`/patients/${id}/chat`}
            title="Clinical Copilot"
            subtitle="Grounded in this patient's record"
            greeting="I've reviewed this patient's record across all hospitals. Ask me about history, labs, medications, or check a drug before prescribing (e.g. “prescribe amoxicillin”)."
            suggestions={['Summarize history', 'Current medications', 'Recent labs', 'Allergies', 'Risk assessment', 'prescribe ibuprofen']}
          />
        </div>
      )}
    </div>
  );
}

function ReleaseButton({ patientId }) {
  const release = async () => {
    if (!confirm('Release your access to this patient? You will need a new consent to view the record again.')) return;
    try {
      const list = await api.get('/consents');
      const c = list.find((x) => String(x.patient_id) === String(patientId) && x.effective_status === 'approved');
      if (c) await api.post(`/consents/${c.id}/revoke`);
      toast.success('Access released');
      window.location.assign('/doctor/patients');
    } catch (e) {
      toast.error(e.message);
    }
  };
  return <button className="btn btn-sm bg-white/10 text-white hover:bg-white/20" onClick={release}><LogOut className="h-3.5 w-3.5" /> Release</button>;
}

const emptyRx = () => ({ name: '', dosage: '', frequency: '', duration: '', instructions: '' });
const emptyLab = () => ({ test_name: '', value: '', unit: '', ref_low: '', ref_high: '' });

export function EncounterModal({ patientId, doctorId, onClose, onSaved }) {
  const [f, setF] = useState({ type: 'OPD', date: today(), chief_complaint: '', symptoms: '', diagnosis: '', notes: '', follow_up_date: '' });
  const [vitals, setVitals] = useState({ bp_sys: '', bp_dia: '', pulse: '', temp: '', spo2: '', glucose: '', weight: '', resp_rate: '' });
  const [rx, setRx] = useState([]);
  const [labs, setLabs] = useState([]);
  const [addDx, setAddDx] = useState({ on: false, chronic: false, icd_code: '' });
  const [rxAlerts, setRxAlerts] = useState({});
  const [blocking, setBlocking] = useState(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [busy, setBusy] = useState(false);
  const timers = useRef({});

  const checkRx = (i, name) => {
    clearTimeout(timers.current[i]);
    if (name.trim().length < 3) return setRxAlerts((a) => ({ ...a, [i]: null }));
    timers.current[i] = setTimeout(async () => {
      setRxAlerts((a) => ({ ...a, [i]: 'loading' }));
      try {
        const { alerts } = await api.post(`/patients/${patientId}/check-drug`, { name });
        setRxAlerts((a) => ({ ...a, [i]: alerts }));
      } catch {
        setRxAlerts((a) => ({ ...a, [i]: null }));
      }
    }, 450);
  };

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const setRow = (list, setList, i, k, v) => setList(list.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));

  const submit = async (override = false) => {
    setBusy(true);
    try {
      const body = {
        ...clean(f),
        vitals: clean(vitals),
        prescriptions: rx.filter((r) => r.name.trim()).map(clean),
        labs: labs.filter((l) => l.test_name.trim()).map(clean),
        conditions: addDx.on && f.diagnosis ? [clean({ name: f.diagnosis, icd_code: addDx.icd_code, chronic: addDx.chronic, status: 'active' })] : [],
      };
      if (override) Object.assign(body, { override: true, override_reason: overrideReason });
      if (doctorId) body.doctor_id = doctorId;
      const r = await api.post(`/patients/${patientId}/encounters`, body);
      toast.success(
        r.appointment_completed
          ? 'Visit recorded · appointment marked completed'
          : r.pending_completed
            ? 'Visit recorded · patient marked completed'
            : `Visit recorded · hash ${r.hash.slice(0, 10)}…`
      );
      onSaved();
    } catch (e) {
      if (e.status === 409 && e.data?.alerts) setBlocking(e.data.alerts);
      else toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const vf = [['bp_sys', 'BP systolic', 'mmHg'], ['bp_dia', 'BP diastolic', 'mmHg'], ['pulse', 'Pulse', 'bpm'], ['temp', 'Temp', '°F'], ['spo2', 'SpO₂', '%'], ['glucose', 'Glucose', 'mg/dL'], ['weight', 'Weight', 'kg'], ['resp_rate', 'Resp. rate', '/min']];

  return (
    <Modal open onClose={onClose} title="Record new visit" size="xl"
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || !f.chief_complaint.trim()} onClick={() => submit(false)}>{busy ? 'Saving…' : 'Save visit'}</button></>}>
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Visit type">
            <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{['OPD', 'IPD', 'Emergency', 'Follow-up', 'Teleconsult', 'Routine Checkup'].map((t) => <option key={t}>{t}</option>)}</select>
          </Field>
          <Field label="Date"><input type="date" className="input" max={today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Chief complaint" className="sm:col-span-2"><input className="input" required value={f.chief_complaint} onChange={(e) => setF({ ...f, chief_complaint: e.target.value })} placeholder="Chest discomfort on exertion" /></Field>
          <Field label="Symptoms / history" className="sm:col-span-2"><textarea className="input min-h-20" value={f.symptoms} onChange={(e) => setF({ ...f, symptoms: e.target.value })} /></Field>
          <Field label="Clinical notes / examination" className="sm:col-span-2"><textarea className="input min-h-20" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-slate-800">Vitals</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {vf.map(([k, l, u]) => (
              <Field key={k} label={<span className="text-xs">{l} <span className="text-slate-400">{u}</span></span>}>
                <input type="number" step="any" className="input" value={vitals[k]} onChange={(e) => setVitals({ ...vitals, [k]: e.target.value })} />
              </Field>
            ))}
          </div>
        </div>

        <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
          <Field label="Diagnosis" className="sm:col-span-2"><input className="input" value={f.diagnosis} onChange={(e) => setF({ ...f, diagnosis: e.target.value })} placeholder="Stable angina" /></Field>
          <Field label="Follow-up date"><input type="date" className="input" min={today()} value={f.follow_up_date} onChange={(e) => setF({ ...f, follow_up_date: e.target.value })} /></Field>
          <div className="space-y-2 pt-6 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-sky-600" checked={addDx.on} onChange={(e) => setAddDx({ ...addDx, on: e.target.checked })} /> Add to problem list</label>
            {addDx.on && <label className="flex items-center gap-2"><input type="checkbox" className="accent-sky-600" checked={addDx.chronic} onChange={(e) => setAddDx({ ...addDx, chronic: e.target.checked })} /> Chronic</label>}
          </div>
          {addDx.on && <Field label="ICD-10 code"><input className="input" value={addDx.icd_code} onChange={(e) => setAddDx({ ...addDx, icd_code: e.target.value })} placeholder="I20.8" /></Field>}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">Prescription <span className="font-normal text-slate-500">— checked live against allergies, interactions & conditions</span></p>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setRx([...rx, emptyRx()])}><Plus className="h-3.5 w-3.5" /> Add medicine</button>
          </div>
          <div className="space-y-3">
            {rx.map((r, i) => {
              const al = rxAlerts[i];
              const critical = Array.isArray(al) && al.some((a) => a.level === 'critical');
              return (
                <div key={i} className={clsx('rounded-xl border p-3', critical ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200')}>
                  <div className="grid gap-2 sm:grid-cols-12">
                    <input className="input sm:col-span-3" placeholder="Medicine" value={r.name} onChange={(e) => { setRow(rx, setRx, i, 'name', e.target.value); checkRx(i, e.target.value); }} />
                    <input className="input sm:col-span-2" placeholder="Dosage" value={r.dosage} onChange={(e) => setRow(rx, setRx, i, 'dosage', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Frequency" value={r.frequency} onChange={(e) => setRow(rx, setRx, i, 'frequency', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Duration" value={r.duration} onChange={(e) => setRow(rx, setRx, i, 'duration', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Instructions" value={r.instructions} onChange={(e) => setRow(rx, setRx, i, 'instructions', e.target.value)} />
                    <button type="button" className="btn-ghost text-rose-600 sm:col-span-1" onClick={() => { setRx(rx.filter((_, j) => j !== i)); setRxAlerts({}); }} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  {al === 'loading' && <p className="mt-2 flex items-center gap-2 text-xs text-slate-500"><Spinner className="h-3 w-3" /> Checking safety…</p>}
                  {Array.isArray(al) && (al.length ? (
                    <div className="mt-2 space-y-1">
                      {al.map((a, j) => (
                        <p key={j} className={clsx('flex items-start gap-1.5 text-xs font-medium', a.level === 'critical' ? 'text-rose-700' : 'text-amber-700')}>
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{a.message}
                        </p>
                      ))}
                    </div>
                  ) : <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> No conflicts found</p>)}
                </div>
              );
            })}
            {!rx.length && <p className="text-sm text-slate-400">No medicines added.</p>}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">Lab results</p>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setLabs([...labs, emptyLab()])}><Plus className="h-3.5 w-3.5" /> Add result</button>
          </div>
          <div className="space-y-2">
            {labs.map((l, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-12">
                <input className="input sm:col-span-4" placeholder="Test" value={l.test_name} onChange={(e) => setRow(labs, setLabs, i, 'test_name', e.target.value)} />
                <input className="input sm:col-span-2" type="number" step="any" placeholder="Value" value={l.value} onChange={(e) => setRow(labs, setLabs, i, 'value', e.target.value)} />
                <input className="input sm:col-span-2" placeholder="Unit" value={l.unit} onChange={(e) => setRow(labs, setLabs, i, 'unit', e.target.value)} />
                <input className="input sm:col-span-1" type="number" step="any" placeholder="Low" value={l.ref_low} onChange={(e) => setRow(labs, setLabs, i, 'ref_low', e.target.value)} />
                <input className="input sm:col-span-2" type="number" step="any" placeholder="High" value={l.ref_high} onChange={(e) => setRow(labs, setLabs, i, 'ref_high', e.target.value)} />
                <button type="button" className="btn-ghost text-rose-600 sm:col-span-1" onClick={() => setLabs(labs.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Modal open={!!blocking} onClose={() => setBlocking(null)} title="Prescription safety alert" size="md">
        {blocking && (
          <div className="space-y-4">
            <Alert tone="red" icon={ShieldAlert} title="Critical safety issues were found">
              <ul className="mt-1 list-disc space-y-1 pl-4">{blocking.map((a, i) => <li key={i}>{a.message}</li>)}</ul>
            </Alert>
            <p className="text-sm text-slate-600">Revise the prescription, or document a clinical justification to override. Overrides are recorded in the audit ledger.</p>
            <Field label="Override justification"><textarea className="input min-h-20" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="e.g. Allergy history was mild rash in childhood; tolerated cephalosporins previously" /></Field>
            <div className="flex justify-end gap-2">
              <button className="btn-secondary" onClick={() => setBlocking(null)}>Revise prescription</button>
              <button className="btn-danger" disabled={overrideReason.trim().length < 5 || busy} onClick={() => { setBlocking(null); submit(true); }}>Override & save</button>
            </div>
          </div>
        )}
      </Modal>
    </Modal>
  );
}
