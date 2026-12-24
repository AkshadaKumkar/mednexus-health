import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ClipboardList, Inbox, CheckCircle2, Clock, XCircle, Play, Upload, Eye, Ban, ScanLine } from 'lucide-react';
import { api, openBlob } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Table, Tabs, StatusBadge, Modal, Field, Alert } from '../../components/ui';

const TABS = [
  { id: 'total', label: 'Total', icon: ClipboardList },
  { id: 'request', label: 'Request', icon: Inbox },
  { id: 'completed', label: 'Completed', icon: CheckCircle2 },
  { id: 'pending', label: 'Pending', icon: Clock },
  { id: 'rejected', label: 'Rejected', icon: XCircle },
];

const MATCH = {
  total: () => true,
  request: (t) => t.status === 'pending',
  completed: (t) => t.status === 'completed',
  pending: (t) => t.status === 'in_progress',
  rejected: (t) => t.status === 'rejected',
};

const EMPTY = {
  total: { title: 'No requested tests yet', text: 'When a doctor or hospital sends a test request to your laboratory, it will appear here.' },
  request: { title: 'No new requests', text: 'New test requests addressed to your laboratory will appear here.' },
  completed: { title: 'No completed tests', text: 'Upload a report for a started request and it will move here.' },
  pending: { title: 'No pending tests', text: 'Tests you have started but not yet completed will appear here.' },
  rejected: { title: 'No rejected requests', text: 'Requests your laboratory declines will appear here.' },
};

export default function LabRequestedTests() {
  const { data, error, loading, reload } = useFetch('/lab/requested-tests');
  const [tab, setTab] = useState('total');
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  if (loading && !data) return <PageLoader />;
  if (error) return <Alert tone="red" icon={XCircle} title="Could not load requested tests">{error.message}</Alert>;

  const { counts, requests } = data;
  const tabs = TABS.map((t) => ({ ...t, count: counts[t.id] ?? 0 }));
  const rows = requests.filter(MATCH[tab]);
  const empty = { ...EMPTY[tab], action: <Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link> };

  const start = async (t) => {
    try {
      await api.post(`/lab/requests/${t.id}/start`);
      toast.success('Test started — upload the report when ready');
      nav(`/lab/upload?q=${encodeURIComponent(t.health_id)}&request=${t.id}&test_type=${encodeURIComponent(t.test_type)}`);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const continueUpload = (t) => nav(`/lab/upload?q=${encodeURIComponent(t.health_id)}&request=${t.id}&test_type=${encodeURIComponent(t.test_type)}`);

  const openReject = (t) => {
    setRejecting(t);
    setReason('');
  };

  const submitReject = async (e) => {
    e.preventDefault();
    if (!rejecting) return;
    setBusy(true);
    try {
      await api.post(`/lab/requests/${rejecting.id}/reject`, { reason: reason.trim() || null });
      toast.success(`${rejecting.test_type} request rejected`);
      setRejecting(null);
      setReason('');
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Requested Tests" subtitle="Every test request addressed to your laboratory" icon={ClipboardList}
        actions={<Link to="/lab/scan" className="btn-secondary"><ScanLine className="h-4 w-4" /> Scan patient card</Link>} />
      <div className="card overflow-hidden">
        <div className="px-4 pt-2 sm:px-5"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>
        <div className="p-3 sm:p-5">
          <Table
            rows={rows}
            empty={empty}
            columns={[
              {
                key: 'patient_name', label: 'Patient', render: (t) => (
                  <div>
                    <p className="font-semibold text-slate-900">{t.patient_name || '—'}</p>
                    <p className="font-mono text-xs text-slate-500">{t.health_id || '—'}</p>
                  </div>
                ),
              },
              {
                key: 'test_type', label: 'Test', render: (t) => (
                  <div>
                    <p className="font-semibold text-slate-800">{t.test_type}</p>
                    <p className="text-xs text-slate-500">
                      {t.doctor_name ? `Dr. ${t.doctor_name}` : 'Hospital front desk'}{t.hospital_name ? ` · ${t.hospital_name}` : ''}
                    </p>
                  </div>
                ),
              },
              {
                key: 'prescription_text', label: 'Prescription', render: (t) => (
                  <p className="max-w-xs text-sm text-slate-700 whitespace-pre-wrap">{t.prescription_text}</p>
                ),
              },
              {
                key: 'status', label: 'Status', render: (t) => (
                  <div>
                    <StatusBadge status={t.status} />
                    {t.status === 'rejected' && t.rejection_reason && <p className="mt-1 text-xs text-rose-600">Reason: {t.rejection_reason}</p>}
                  </div>
                ),
              },
              { key: 'created_at', label: 'Requested', render: (t) => fmtDate(t.created_at) },
              {
                key: 'action', label: '', className: 'text-right', render: (t) => (
                  <div className="flex flex-wrap justify-end gap-1">
                    {t.status === 'pending' && t.can_start && (
                      <>
                        <button className="btn-primary btn-sm" onClick={() => start(t)}><Play className="h-3.5 w-3.5" /> Start test</button>
                        <button className="btn-secondary btn-sm text-rose-600" onClick={() => openReject(t)}><Ban className="h-3.5 w-3.5" /> Reject</button>
                      </>
                    )}
                    {t.status === 'in_progress' && (
                      <button className="btn-secondary btn-sm" onClick={() => continueUpload(t)}><Upload className="h-3.5 w-3.5" /> Continue upload</button>
                    )}
                    {t.status === 'completed' && t.report_document_id && (
                      <button className="btn-ghost btn-sm text-teal-700" onClick={() => openBlob(`/documents/${t.report_document_id}`, `${t.test_type} report`).catch((e) => toast.error(e.message))}>
                        <Eye className="h-3.5 w-3.5" /> View report
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>
      <p className="text-xs text-slate-500">Only requests addressed to {data.lab?.name || 'your laboratory'} are listed here. A request starts as new, moves to Pending once you start the test, and becomes Completed when the report is uploaded.</p>

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title="Reject test request" size="sm">
        {rejecting && (
          <form onSubmit={submitReject} className="space-y-4">
            <p className="text-sm text-slate-600">
              Reject <span className="font-semibold text-slate-900">{rejecting.test_type}</span> for <span className="font-semibold text-slate-900">{rejecting.patient_name}</span>? The doctor and patient will be notified.
            </p>
            <Field label="Reason (optional)" hint="Shown to the doctor and patient.">
              <textarea className="input min-h-20" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Sample collection not available today" />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setRejecting(null)}>Cancel</button>
              <button className="btn-primary bg-rose-600 hover:bg-rose-700" disabled={busy}>{busy ? 'Rejecting…' : 'Reject request'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
