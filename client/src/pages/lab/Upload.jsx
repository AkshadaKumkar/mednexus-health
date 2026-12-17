import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Upload as UploadIcon, ArrowLeft, FlaskConical, FileUp } from 'lucide-react';
import { api } from '../../lib/api';
import { today, fmtDate } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Spinner, Field } from '../../components/ui';

const LAB_SERVICES = ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'];

export default function LabUpload() {
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const q = params.get('q') || '';
  const requestId = params.get('request') || '';
  const presetType = params.get('test_type') || '';
  const [patient, setPatient] = useState(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [title, setTitle] = useState('');
  const [testType, setTestType] = useState(presetType || LAB_SERVICES[0]);
  const [docDate, setDocDate] = useState(today());
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);

  const lookup = useCallback(async (value) => {
    const v = (value ?? '').trim();
    if (!v) return;
    setLookupBusy(true);
    setPatient(null);
    try {
      setPatient(await api.get(`/lab/lookup?q=${encodeURIComponent(v)}`));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLookupBusy(false);
    }
  }, []);

  useEffect(() => {
    if (q) lookup(q);
  }, [q, lookup]);

  const submit = async (e) => {
    e.preventDefault();
    if (!patient) return toast.error('Look up the patient first');
    if (!file) return toast.error('Attach the report file');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('q', patient.health_id);
      fd.append('title', title);
      fd.append('doc_date', docDate);
      fd.append('test_type', testType);
      if (requestId) fd.append('test_request_id', requestId);
      fd.append('tests', '[]');
      fd.append('file', file);
      await api.post('/lab/upload', fd);
      toast.success('Report uploaded to the patient\u2019s profile');
      nav('/lab/reports');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Upload Lab Report" subtitle="Attach the report file to the patient's profile" icon={UploadIcon} />
      {!q || !patient ? (
        <div className="card mx-auto max-w-xl p-8">
          {lookupBusy ? (
            <div className="flex h-40 items-center justify-center"><Spinner className="h-8 w-8" /></div>
          ) : (
            <>
              <p className="font-semibold text-slate-800">{q ? `No patient matched "${q}"` : 'Choose a patient first'}</p>
              <p className="mt-1 text-sm text-slate-500">Scan the patient&apos;s health card or enter their Health ID, then upload the test report.</p>
              <button className="btn-primary mt-5" onClick={() => nav(q ? `/lab/scan?q=${encodeURIComponent(q)}` : '/lab/scan')}>
                <ArrowLeft className="h-4 w-4" /> Go to scan
              </button>
            </>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="card p-6">
              <h3 className="mb-4 font-semibold text-slate-900">Report details</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Report title" className="sm:col-span-2">
                  <input className="input" required minLength={2} maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Complete Blood Count (CBC)" />
                </Field>
                <Field label="Report date">
                  <input type="date" className="input" value={docDate} max={today()} onChange={(e) => setDocDate(e.target.value)} />
                </Field>
                <Field label="Test type" hint={requestId ? 'Locked to the doctor’s request' : 'Only services enabled in your lab can be uploaded'}>
                  <select className="input" value={testType} disabled={!!requestId} onChange={(e) => setTestType(e.target.value)}>
                    {(presetType && !LAB_SERVICES.includes(presetType) ? [presetType, ...LAB_SERVICES] : LAB_SERVICES).map((s) => <option key={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Report file (PDF or image, max 10 MB)" className="sm:col-span-2">
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="input file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-blue-700" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                </Field>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-6">
              <h3 className="mb-3 font-semibold text-slate-900">Patient</h3>
              <div className="flex items-center gap-3">
                <Avatar name={patient.name} className="h-12 w-12" />
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900">{patient.name}</p>
                  <p className="font-mono text-xs text-blue-700">{patient.health_id}</p>
                  <p className="text-xs text-slate-500">{patient.age} yrs · {patient.gender} · {patient.blood_group || '—'}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-500">{patient.lab_reports} report{patient.lab_reports === 1 ? '' : 's'} uploaded by your lab{patient.last_report ? ` · last ${fmtDate(patient.last_report.created_at)}` : ''}.</p>
              <button type="button" className="btn-secondary mt-4 w-full" onClick={() => { setParams({}); nav('/lab/scan'); }}>
                <ArrowLeft className="h-4 w-4" /> Change patient
              </button>
            </div>
            <Alert tone="blue" icon={FlaskConical} title="What happens on upload">
              The file is encrypted (AES-256-GCM) and stored once. The report is marked verified by your laboratory, the patient is notified instantly, and the upload is written to the audit ledger.
            </Alert>
            <button className="btn-primary w-full py-3" disabled={busy || !file || !title.trim()}>
              {busy ? <Spinner className="h-4 w-4 text-white" /> : <FileUp className="h-4 w-4" />} Upload to patient profile
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
