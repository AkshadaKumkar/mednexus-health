import { FolderHeart } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import PatientChart from '../../components/PatientChart';

export default function PatientRecords() {
  return (
    <div>
      <PageHeader title="My Health Records" subtitle="Your complete history from every hospital in the network" icon={FolderHeart} />
      <PatientChart patientId="me" role="patient" />
    </div>
  );
}
