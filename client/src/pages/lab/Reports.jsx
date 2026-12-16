import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FileText, ScanLine, Download, ExternalLink, Pencil, Trash2, Plus, Save, AlertTriangle } from 'lucide-react';
import { useFetch, fmtDateTime, fileSize } from '../../lib/utils';
import { api, openBlob } from '../../lib/api';
import { PageHeader, PageLoader, Table, Badge, Modal, Field, Alert } from '../../components/ui';

const FLAGS = [
  { value: '', label: 'Auto from range' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export default function LabReports() {
  const { data, reload } = useFetch('/lab/reports');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [delBusy, setDelBusy] = useState(false);

  if (!data) return <PageLoader />;

  const confirmDelete = async () => {
    if (!deleting) return;
    setDelBusy(true);
    try {
      await api.del(`/lab/reports/${deleting.id}`);
      toast.success(`"${deleting.title}" deleted`);
      setDeleting(null);
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDelBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Reports" subtitle="Every report your laboratory uploaded — open, edit or remove them as needed" icon={FileText}
        actions={<Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link>} />
      <div className="card p-3 sm:p-5">
        <Table
          rows={data}
          empty={{ title: 'No reports yet', text: 'Upload a lab report from the scan page — it will appear here and on the patient\u2019s profile.', action: <Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link> }}
          columns={[
            { key: 'title', label: 'Report', render: (d) => (
              <div>
                <p className="font-semibold text-slate-800">{d.title}</p>
                <p className="text-xs text-slate-500">{d.patient_name} · <span className="font-mono text-blue-700">{d.health_id}</span></p>
                {d.tests?.length > 0 && <p className="mt-0.5 text-[11px] text-slate-500">{d.tests.length} structured result{d.tests.length > 1 ? 's' : ''}</p>}
              </div>
            ) },
            { key: 'doc_date', label: 'Report date', render: (d) => d.doc_date ?? '—' },
            { key: 'created_at', label: 'Uploaded', render: (d) => <span className="text-sm text-slate-600">{fmtDateTime(d.created_at)}</span> },
            { key: 'size', label: 'File', render: (d) => <span className="text-sm text-slate-600">{d.mime?.split('/')[1]?.toUpperCase() || 'FILE'} · {fileSize(d.size || 0)}</span> },
            { key: 'verified', label: 'Status', render: () => <Badge tone="green">Verified</Badge> },
            { key: 'actions', label: '', className: 'text-right', render: (d) => (
              <span className="flex flex-wrap justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Edit report" onClick={() => setEditing(d)}><Pencil className="h-4 w-4" /></button>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Open" onClick={() => openBlob(`/documents/${d.id}`, d.title)}><ExternalLink className="h-4 w-4" /></button>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" title="Download" onClick={() => openBlob(`/documents/${d.id}`, d.title, true)}><Download className="h-4 w-4" /></button>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Delete report" onClick={() => setDeleting(d)}><Trash2 className="h-4 w-4" /></button>
              </span>
            ) },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500">Reports are accessible only to this laboratory account, the patient, and their consenting doctors. Downloads are integrity-checked against the stored SHA-256 hash.</p>

      {editing && (
        <EditReportModal
          key={editing.id}
          report={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}

      <Modal
        open={!!deleting}
        onClose={() => !delBusy && setDeleting(null)}
        title="Delete lab report"
        size="sm"
        footer={(
          <>
            <button type="button" className="btn-secondary" onClick={() => setDeleting(null)} disabled={delBusy}>Cancel</button>
            <button type="button" className="btn-danger" onClick={confirmDelete} disabled={delBusy}>
              <Trash2 className="h-4 w-4" /> {delBusy ? 'Deleting…' : 'Delete report'}
            </button>
          </>
        )}
      >
        {deleting && (
          <div className="space-y-3">
            <Alert tone="red" icon={AlertTriangle} title="This cannot be undone">
              The encrypted file and its structured test results will be removed from {deleting.patient_name}&rsquo;s profile, and the patient will be notified.
              {deleting.request_id ? ' The linked test request will be reopened so a corrected report can be uploaded.' : ''}
            </Alert>
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <p className="font-semibold text-slate-900">{deleting.title}</p>
              <p className="text-xs text-slate-500">{deleting.patient_name} · {deleting.health_id} · {deleting.doc_date || 'No date'}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function EditReportModal({ report, onClose, onSaved }) {
  const [title, setTitle] = useState(report.title || '');
  const [docDate, setDocDate] = useState(report.doc_date || '');
  const [file, setFile] = useState(null);
  const [tests, setTests] = useState(() => (report.tests || []).map((t) => ({
    test_name: t.test_name ?? '',
    value: t.value != null ? String(t.value) : '',
    unit: t.unit ?? '',
    ref_low: t.ref_low != null ? String(t.ref_low) : '',
    ref_high: t.ref_high != null ? String(t.ref_high) : '',
    flag: t.flag ?? '',
  })));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const setRow = (i, k, v) => setTests((rows) => rows.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));
  const addRow = () => setTests((rows) => [...rows, { test_name: '', value: '', unit: '', ref_low: '', ref_high: '', flag: '' }]);
  const removeRow = (i) => setTests((rows) => rows.filter((_, idx) => idx !== i));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (title.trim().length < 2) return setErr('Report title must be at least 2 characters');
    const cleaned = [];
    for (const r of tests) {
      const name = r.test_name.trim();
      const val = String(r.value).trim();
      if (!name && !val) continue;
      if (!name) return setErr('Every test row needs a test name');
      if (val === '' || Number.isNaN(Number(val))) return setErr(`Enter a numeric value for "${name}"`);
      cleaned.push({
        test_name: name,
        value: Number(val),
        unit: r.unit.trim() || null,
        ref_low: String(r.ref_low).trim() === '' ? null : Number(r.ref_low),
        ref_high: String(r.ref_high).trim() === '' ? null : Number(r.ref_high),
        flag: r.flag || undefined,
      });
    }
    if (cleaned.some((r) => r.ref_low != null && Number.isNaN(r.ref_low))) return setErr('Reference low must be a number');
    if (cleaned.some((r) => r.ref_high != null && Number.isNaN(r.ref_high))) return setErr('Reference high must be a number');

    const fd = new FormData();
    fd.append('title', title.trim());
    if (docDate) fd.append('doc_date', docDate);
    fd.append('tests', JSON.stringify(cleaned));
    if (file) fd.append('file', file);

    setBusy(true);
    try {
      await api.patch(`/lab/reports/${report.id}`, fd);
      toast.success('Report updated');
      onSaved();
    } catch (error) {
      setErr(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => !busy && onClose()} title="Edit lab report" size="lg">
      <form onSubmit={submit} className="space-y-5">
        {err && <Alert tone="red" title="Could not save changes">{err}</Alert>}
        <div className="rounded-lg bg-blue-50 px-4 py-2.5 text-xs text-blue-800">
          Patient: <b>{report.patient_name}</b> · <span className="font-mono">{report.health_id}</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Report title" className="sm:col-span-2">
            <input required className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Complete Blood Count (CBC)" />
          </Field>
          <Field label="Report date">
            <input type="date" className="input" value={docDate} onChange={(e) => setDocDate(e.target.value)} />
          </Field>
          <Field label="Replace file (optional)" hint="Leave empty to keep the current file. PDF, JPG, PNG or WEBP up to 10 MB.">
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-xs text-slate-600 file:mr-3 file:rounded-l-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </Field>
        </div>
        {file && <p className="text-xs font-medium text-blue-700">New file selected: {file.name} ({fileSize(file.size)})</p>}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-800">Structured test results</p>
            <button type="button" className="btn-secondary btn-sm" onClick={addRow}><Plus className="h-3.5 w-3.5" /> Add test</button>
          </div>
          {tests.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-4 text-center text-xs text-slate-500">No structured results attached. Add rows if this report contains numeric lab values.</p>
          ) : (
            <div className="space-y-2">
              {tests.map((r, i) => (
                <div key={i} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,.8fr)_minmax(0,.8fr)_minmax(0,.8fr)_minmax(0,.8fr)_minmax(0,1.2fr)_auto] sm:items-center">
                  <input className="input min-w-0" placeholder="Test name (Haemoglobin)" value={r.test_name} onChange={(e) => setRow(i, 'test_name', e.target.value)} aria-label="Test name" />
                  <input className="input min-w-0" placeholder="Value" inputMode="decimal" value={r.value} onChange={(e) => setRow(i, 'value', e.target.value)} aria-label="Value" />
                  <input className="input min-w-0" placeholder="Unit (g/dL)" value={r.unit} onChange={(e) => setRow(i, 'unit', e.target.value)} aria-label="Unit" />
                  <input className="input min-w-0 px-2.5" placeholder="Low" inputMode="decimal" value={r.ref_low} onChange={(e) => setRow(i, 'ref_low', e.target.value)} aria-label="Reference low" />
                  <input className="input min-w-0 px-2.5" placeholder="High" inputMode="decimal" value={r.ref_high} onChange={(e) => setRow(i, 'ref_high', e.target.value)} aria-label="Reference high" />
                  <select className="input min-w-0" value={r.flag} onChange={(e) => setRow(i, 'flag', e.target.value)} aria-label="Flag">
                    {FLAGS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                  </select>
                  <button type="button" className="justify-self-start rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:justify-self-center" onClick={() => removeRow(i)} title="Remove test"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">Saving replaces this report&rsquo;s stored test results and records the change in the audit trail.</p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}><Save className="h-4 w-4" /> {busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </Modal>
  );
}
