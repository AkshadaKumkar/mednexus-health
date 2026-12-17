import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import PatientChart from '../../components/PatientChart';

export default function HospitalPatientView() {
  const { id } = useParams();
  return (
    <div className="space-y-4">
      <Link to="/hospital/patients" className="no-print inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to patients</Link>
      <PatientChart patientId={id} role="hospital" />
    </div>
  );
}
