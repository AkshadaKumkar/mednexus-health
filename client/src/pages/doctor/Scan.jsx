import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ScanLine, Search, Camera, ShieldCheck, Send, KeyRound, Siren, Hourglass, ArrowRight, Fingerprint, Droplet } from 'lucide-react';
import { api } from '../../lib/api';
import { fmtDateTime } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Badge, Modal, Field, Spinner } from '../../components/ui';
import QRScanner from '../../components/QRScanner';

export default function DoctorScan() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [camera, setCamera] = useState(false);
  const [patient, setPatient] = useState(null);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null);
  const nav = useNavigate();

  const lookup = useCallback(async (value) => {
    const v = (value ?? '').trim();
    if (!v) return;
    setBusy(true);
    setPatient(null);
    try {
      setPatient(await api.get(`/patients/lookup?q=${encodeURIComponent(v)}`));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const initial = params.get('q');
    if (initial) lookup(initial);
  }, [params, lookup]);

  useEffect(() => {
    const h = (e) => {
      if (patient && e.detail?.patientId === patient.id) lookup(patient.health_id);
    };
    window.addEventListener('mnx:consent', h);
    return () => window.removeEventListener('mnx:consent', h);
  }, [patient, lookup]);

  const onScan = useCallback((text) => {
    setCamera(false);
    setQ(text);
    setParams({ q: text });
  }, [setParams]);

  return (
    <div>
      <PageHeader title="Find Patient" subtitle="Scan a MedNexus health card or enter a Health ID" icon={ScanLine} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="card space-y-4 p-6 lg:col-span-2">
          <form onSubmit={(e) => { e.preventDefault(); setParams({ q }); }} className="space-y-3">
            <Field label="Health ID or card link">
              <div className="relative">
                <Fingerprint className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input className="input pl-9 font-mono uppercase" placeholder="MNX-XXXX-XXXX-XXXX" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </Field>
            <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner className="h-4 w-4 text-white" /> : <Search className="h-4 w-4" />} Look up</button>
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
          <p className="text-xs text-slate-500">Health IDs carry a check digit, so typos are caught before any search is made. Every lookup is recorded in the audit ledger.</p>
        </div>

        <div className="lg:col-span-3">
          {!patient ? (
            <div className="card flex h-full min-h-72 flex-col items-center justify-center p-8 text-center text-slate-500">
              <ScanLine className="h-12 w-12 text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">No patient selected</p>
              <p className="text-sm">Try demo Health ID of any seeded patient from the hospital desk, or scan a card.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="flex items-center gap-4 bg-gradient-to-r from-sky-50 to-teal-50 p-6">
                <Avatar name={patient.name} className="h-14 w-14 text-lg" />
                <div>
                  <p className="text-xl font-bold text-slate-900">{patient.name}</p>
                  <p className="font-mono text-sm text-sky-700">{patient.health_id}</p>
                  <p className="mt-1 flex items-center gap-3 text-sm text-slate-600">
                    <span>{patient.age} yrs · {patient.gender}</span>
                    <span className="flex items-center gap-1"><Droplet className="h-3.5 w-3.5 text-rose-500" />{patient.blood_group || '—'}</span>
                    {patient.city && <span>{patient.city}</span>}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-6">
                {patient.consent ? (
                  <>
                    <Alert tone={patient.consent.emergency ? 'red' : 'green'} icon={patient.consent.emergency ? Siren : ShieldCheck} title={patient.consent.emergency ? 'Emergency access active' : 'You have access'}>
                      Valid until {fmtDateTime(patient.consent.expires_at)}
                    </Alert>
                    <button className="btn-primary w-full py-3" onClick={() => nav(`/doctor/patients/${patient.id}`)}>Open patient record <ArrowRight className="h-4 w-4" /></button>
                  </>
                ) : (
                  <>
                    {patient.pending ? (
                      <Alert tone="amber" icon={Hourglass} title="Waiting for patient approval">
                        Request sent {fmtDateTime(patient.pending.requested_at)}. The patient has been notified — this page updates automatically when they respond.
                      </Alert>
                    ) : (
                      <Alert tone="blue" icon={ShieldCheck} title="Consent required">Medical records are visible only after the patient approves access.</Alert>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <button className="btn-primary py-3" disabled={!!patient.pending} onClick={() => setModal('request')}><Send className="h-4 w-4" /> Request access</button>
                      <button className="btn-secondary py-3" onClick={() => setModal('code')}><KeyRound className="h-4 w-4" /> Enter share code</button>
                    </div>
                    <button className="btn w-full border border-rose-200 bg-rose-50 py-3 text-rose-700 hover:bg-rose-100" onClick={() => setModal('emergency')}>
                      <Siren className="h-4 w-4" /> Emergency break-glass access
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      {patient && (
        <AccessModals
          mode={modal}
          patient={patient}
          onClose={() => setModal(null)}
          onDone={(granted) => {
            setModal(null);
            if (granted) nav(`/doctor/patients/${patient.id}`);
            else lookup(patient.health_id);
          }}
        />
      )}
    </div>
  );
}

function AccessModals({ mode, patient, onClose, onDone }) {
  const [purpose, setPurpose] = useState('');
  const [days, setDays] = useState(30);
  const [code, setCode] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Modal open={mode === 'request'} onClose={onClose} title="Request record access">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/consents/request', { patientId: patient.id, purpose, days: Number(days) }); toast.success('Request sent to patient'); onDone(false); }); }}>
          <Field label="Purpose of access"><input className="input" required minLength={3} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Cardiology consultation — chest pain evaluation" /></Field>
          <Field label="Requested duration">
            <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>{[1, 7, 15, 30, 90, 180].map((d) => <option key={d} value={d}>{d} day{d > 1 ? 's' : ''}</option>)}</select>
          </Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>Send request</button></div>
        </form>
      </Modal>
      <Modal open={mode === 'code'} onClose={onClose} title="Enter patient's share code" size="sm">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.post('/consents/share-code', { healthId: patient.health_id, code, days: 7 }); toast.success('Access granted'); onDone(true); }); }}>
          <p className="text-sm text-slate-600">Ask the patient to open <b>Access & Consent → Generate share code</b> in their app and read out the 6-digit code.</p>
          <input className="input text-center font-mono text-2xl tracking-[0.5em]" inputMode="numeric" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy || code.length !== 6}>Verify code</button></div>
        </form>
      </Modal>
      <Modal open={mode === 'emergency'} onClose={onClose} title="Emergency break-glass access">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await api.post('/consents/emergency', { patientId: patient.id, reason }); toast.success(`Emergency access granted for 24h${r.emergencyContactAlerted ? ' — emergency contact notified' : ''}`); onDone(true); }); }}>
          <Alert tone="red" icon={Siren} title="Use only when the patient cannot consent and delay would cause harm">
            Access is limited to 24 hours. The patient and your hospital administrator are alerted immediately, and this access is permanently flagged in the audit ledger for review.
          </Alert>
          <Field label="Clinical justification"><textarea className="input min-h-24" required minLength={10} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Unconscious patient brought by ambulance after road accident, need allergy and medication history" /></Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={busy || reason.trim().length < 10}><Siren className="h-4 w-4" /> Break glass</button></div>
        </form>
      </Modal>
    </>
  );
}
