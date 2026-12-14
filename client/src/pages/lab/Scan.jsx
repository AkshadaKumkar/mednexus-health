import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ScanLine, Search, Camera, Fingerprint, Droplet, Upload, ArrowRight, ClipboardList, Play, FileText } from 'lucide-react';
import { api } from '../../lib/api';
import { fmtDate } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Spinner, Field, Badge, StatusBadge } from '../../components/ui';
import QRScanner from '../../components/QRScanner';

export default function LabScan() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [camera, setCamera] = useState(false);
  const [patient, setPatient] = useState(null);
  const [requests, setRequests] = useState([]);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const lookup = useCallback(async (value) => {
    const v = (value ?? '').trim();
    if (!v) return;
    setBusy(true);
    setPatient(null);
    setRequests([]);
    try {
      const p = await api.get(`/lab/lookup?q=${encodeURIComponent(v)}`);
      setPatient(p);
      const r = await api.get(`/lab/requests?q=${encodeURIComponent(p.health_id)}`);
      setRequests(r.requests || []);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  const start = async (t) => {
    try {
      await api.post(`/lab/requests/${t.id}/start`);
      toast.success('Test started');
      nav(`/lab/upload?q=${encodeURIComponent(patient.health_id)}&request=${t.id}&test_type=${encodeURIComponent(t.test_type)}`);
    } catch (e) {
      toast.error(e.message);
    }
  };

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
      <PageHeader title="Scan Patient Card" subtitle="Scan a MedNexus health card or enter a Health ID to attach a report" icon={ScanLine} />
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
          <p className="text-xs text-slate-500">Health IDs carry a check digit, so typos are caught before any search. Labs see only identity details — never clinical history.</p>
        </div>

        <div className="lg:col-span-3">
          {!patient ? (
            <div className="card flex h-full min-h-72 flex-col items-center justify-center p-8 text-center text-slate-500">
              <ScanLine className="h-12 w-12 text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">No patient selected</p>
              <p className="text-sm">Scan the patient&apos;s health card or enter their Health ID to upload a test report.</p>
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="flex items-center gap-4 bg-gradient-to-r from-teal-50 to-sky-50 p-6">
                <Avatar name={patient.name} className="h-14 w-14 text-lg" />
                <div>
                  <p className="text-xl font-bold text-slate-900">{patient.name}</p>
                  <p className="font-mono text-sm text-teal-700">{patient.health_id}</p>
                  <p className="mt-1 flex items-center gap-3 text-sm text-slate-600">
                    <span>{patient.age} yrs · {patient.gender}</span>
                    <span className="flex items-center gap-1"><Droplet className="h-3.5 w-3.5 text-rose-500" />{patient.blood_group || '—'}</span>
                    {patient.city && <span>{patient.city}</span>}
                  </p>
                </div>
              </div>
              <div className="space-y-4 p-6">
                <Alert tone="blue" icon={ScanLine} title={`${patient.lab_reports} report${patient.lab_reports === 1 ? '' : 's'} uploaded by your lab`}>
                  {patient.last_report ? `Last report: "${patient.last_report.title}" on ${fmtDate(patient.last_report.created_at)}.` : 'No previous reports from your lab for this patient.'}
                </Alert>
                <div>
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-sky-600" /> Doctor test requests</p>
                  {requests.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">No lab requests for this patient. You can still upload a report manually below.</p>
                  ) : (
                    <div className="space-y-2">
                      {requests.map((t) => (
                        <div key={t.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">{t.test_type}</span>
                              <StatusBadge status={t.status} />
                              {!t.can_start && t.lab_id && t.status === 'pending' && <Badge tone="slate">Assigned to another lab</Badge>}
                            </div>
                            <span className="text-xs text-slate-500">{fmtDate(t.created_at)}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700">{t.prescription_text}</p>
                          <p className="mt-1 text-xs text-slate-500">Ordered by {t.doctor_name ? `Dr. ${t.doctor_name}` : 'a doctor'}{t.hospital_name ? ` · ${t.hospital_name}` : ''}</p>
                          {t.can_start && (
                            <button className="btn-primary btn-sm mt-3" onClick={() => start(t)}><Play className="h-3.5 w-3.5" /> Start test & upload</button>
                          )}
                          {!t.can_start && t.mine && t.status === 'in_progress' && (
                            <button className="btn-secondary btn-sm mt-3" onClick={() => nav(`/lab/upload?q=${encodeURIComponent(patient.health_id)}&request=${t.id}&test_type=${encodeURIComponent(t.test_type)}`)}><Upload className="h-3.5 w-3.5" /> Continue upload</button>
                          )}
                          {t.status === 'completed' && <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-teal-700"><FileText className="h-3.5 w-3.5" /> Report uploaded</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <button className="btn-secondary w-full py-3" onClick={() => nav(`/lab/upload?q=${encodeURIComponent(patient.health_id)}`)}>
                  <Upload className="h-4 w-4" /> Upload report without a request <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
