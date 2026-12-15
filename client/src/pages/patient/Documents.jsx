import { Upload } from 'lucide-react';
import { useFetch } from '../../lib/utils';
import { PageHeader, PageLoader, Alert } from '../../components/ui';
import { Documents } from '../../components/PatientChart';

export default function PatientDocuments() {
  const { data: rec, error, loading, reload } = useFetch('/patients/me/record');
  if (loading && !rec) return <PageLoader />;
  if (error) return <Alert tone="red" title="Could not load documents">{error.message}</Alert>;
  return (
    <div>
      <PageHeader title="Upload Documents" subtitle="Keep your prescriptions, lab reports and scans in one secure place" icon={Upload} />
      <div className="card p-5">
        <Documents docs={rec.documents} patientId="me" role="patient" reload={reload} />
      </div>
    </div>
  );
}
