import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Upload as UploadIcon, Plus, Trash2, ArrowLeft, FlaskConical, FileUp, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';
import { today, fmtDate } from '../../lib/utils';
import { PageHeader, Alert, Avatar, Spinner, Field, Badge } from '../../components/ui';

const EMPTY_ROW = { test_name: '', value: '', unit: '', ref_low: '', ref_high: '' };
const LAB_SERVICES = ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'];
const SAMPLE = [
  { test_name: 'Hemoglobin', value: '13.2', unit: 'g/dL', ref_low: '13.0', ref_high: '17.0' },
  { test_name: 'Fasting Glucose', value: '148', unit: 'mg/dL', ref_low: '70', ref_high: '100' },
  { test_name: 'HbA1c', value: '7.8', unit: '%', ref_low: '4.0', ref_high: '5.6' },
];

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
  const [rows, setRows] = useState([{ ...EMPTY_ROW }]);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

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

  const validRows = useMemo(
    () => rows.filter((r) => r.test_name.trim() && String(r.value).trim() !== ''),
    [rows]
  );
  const flagged = useMemo(
    () => validRows.filter((r) => (r.ref_low !== '' && Number(r.value) < Number(r.ref_low)) || (r.ref_high !== '' && Number(r.value) > Number(r.ref_high))),
    [validRows]
  );

  const setRow = (i, key, v) => setRows((rs) => rs.map((r, ri) => (ri === i ? { ...r, [key]: v } : r)));
  const addRow = () => setRows((rs) => [...rs, { ...EMPTY_ROW }]);
  const removeRow = (i) => setRows((rs) => (rs.length === 1 ? [{ ...EMPTY_ROW }] : rs.filter((_, ri) => ri !== i)));
  const fillSample = () => setRows(SAMPLE.map((r) => ({ ...r })));

  const submit = async (e) => {
    e.preventDefault();
    if (!patient) return toast.error('Look up the patient first');
    if (!file) return toast.error('Attach the report file');
    const bad = rows.find((r) => r.test_name.trim() && !Number.isFinite(Number(r.value)));
    if (bad) return toast.error(`Enter a numeric value for "${bad.test_name.trim()}"`);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('q', patient.health_id);
      fd.append('title', title);
      fd.append('doc_date', docDate);
      fd.append('test_type', testType);
      if (requestId) fd.append('test_request_id', requestId);
      fd.append('tests', JSON.stringify(validRows.map((r) => ({
        test_name: r.test_name, value: Number(r.value), unit: r.unit || null,
        ref_low: r.ref_low === '' ? null : Number(r.ref_low), ref_high: r.ref_high === '' ? null : Number(r.ref_high),
      }))));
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
      <PageHeader title="Upload Lab Report" subtitle="Attach the report file and test values to the patient's profile" icon={UploadIcon} />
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
                  <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="input file:mr-3 file:rounded-md file:border-0 file:bg-sky-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-sky-700" onChange={(e) => setFile(e.target.files?.[0] || null)} />
                </Field>
              </div>
            </div>

            <div className="card p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-slate-900">Test results</h3>
                  <p className="text-xs text-slate-500">These structured values appear in the patient&apos;s record and AI summary.</p>
                </div>
                <button type="button" className="btn-secondary text-xs" onClick={fillSample}><Sparkles className="h-3.5 w-3.5" /> Fill sample</button>
              </div>
              <div className="space-y-3">
                {rows.map((r, i) => (
                  <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12">
                    <input className="input sm:col-span-3" placeholder="Test name" value={r.test_name} onChange={(e) => setRow(i, 'test_name', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Value" inputMode="decimal" value={r.value} onChange={(e) => setRow(i, 'value', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Unit" value={r.unit} onChange={(e) => setRow(i, 'unit', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Ref low" inputMode="decimal" value={r.ref_low} onChange={(e) => setRow(i, 'ref_low', e.target.value)} />
                    <input className="input sm:col-span-2" placeholder="Ref high" inputMode="decimal" value={r.ref_high} onChange={(e) => setRow(i, 'ref_high', e.target.value)} />
                    <button type="button" className="flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:col-span-1" onClick={() => removeRow(i)} aria-label="Remove row">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn-secondary mt-3" onClick={addRow}><Plus className="h-4 w-4" /> Add test</button>
              {validRows.length > 0 && (
                <p className="mt-3 text-xs text-slate-500">
                  {validRows.length} test{validRows.length > 1 ? 's' : ''} ready
                  {flagged.length > 0 && <> · <Badge tone="red">{flagged.length} out of range</Badge></>}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-6">
              <h3 className="mb-3 font-semibold text-slate-900">Patient</h3>
              <div className="flex items-center gap-3">
                <Avatar name={patient.name} className="h-12 w-12" />
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900">{patient.name}</p>
                  <p className="font-mono text-xs text-teal-700">{patient.health_id}</p>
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
