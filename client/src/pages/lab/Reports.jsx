import { Link } from 'react-router-dom';
import { FileText, ScanLine, Download, ExternalLink } from 'lucide-react';
import { useFetch, fmtDateTime, fileSize } from '../../lib/utils';
import { openBlob } from '../../lib/api';
import { PageHeader, PageLoader, Table, Badge } from '../../components/ui';

export default function LabReports() {
  const { data } = useFetch('/lab/reports');
  if (!data) return <PageLoader />;
  return (
    <div className="space-y-6">
      <PageHeader title="My Reports" subtitle="Every report your laboratory uploaded to patient profiles" icon={FileText}
        actions={<Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link>} />
      <div className="card p-5">
        <Table
          rows={data}
          empty={{ title: 'No reports yet', text: 'Upload a lab report from the scan page — it will appear here and on the patient\u2019s profile.', action: <Link to="/lab/scan" className="btn-primary"><ScanLine className="h-4 w-4" /> Scan patient card</Link> }}
          columns={[
            { key: 'title', label: 'Report', render: (d) => (
              <div>
                <p className="font-semibold text-slate-800">{d.title}</p>
                <p className="text-xs text-slate-500">{d.patient_name} · <span className="font-mono">{d.health_id}</span></p>
              </div>
            ) },
            { key: 'doc_date', label: 'Report date', render: (d) => d.doc_date ?? '—' },
            { key: 'created_at', label: 'Uploaded', render: (d) => <span className="text-sm text-slate-600">{fmtDateTime(d.created_at)}</span> },
            { key: 'size', label: 'File', render: (d) => <span className="text-sm text-slate-600">{d.mime?.split('/')[1]?.toUpperCase() || 'FILE'} · {fileSize(d.size || 0)}</span> },
            { key: 'verified', label: 'Status', render: () => <Badge tone="green">Verified</Badge> },
            { key: 'actions', label: '', className: 'text-right', render: (d) => (
              <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-700" title="Open" onClick={() => openBlob(`/documents/${d.id}`, d.title)}><ExternalLink className="h-4 w-4" /></button>
                <button className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-700" title="Download" onClick={() => openBlob(`/documents/${d.id}`, d.title, true)}><Download className="h-4 w-4" /></button>
              </span>
            ) },
          ]}
        />
      </div>
      <p className="text-xs text-slate-500">Reports are accessible only to this laboratory account, the patient, and their consenting doctors. Downloads are integrity-checked against the stored SHA-256 hash.</p>
    </div>
  );
}
