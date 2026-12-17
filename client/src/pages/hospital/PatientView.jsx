import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Bot, FilePlus2, X } from 'lucide-react';
import PatientChart from '../../components/PatientChart';
import ChatPanel from '../../components/ChatPanel';
import { EncounterModal } from '../doctor/PatientView';

export default function HospitalPatientView() {
  const { id } = useParams();
  const [encounter, setEncounter] = useState(false);
  const [copilot, setCopilot] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <div className="space-y-4">
      <Link to="/hospital/patients" className="no-print inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to patients</Link>
      <PatientChart
        key={key}
        patientId={id}
        role="hospital"
        headerActions={() => (
          <>
            <button className="btn btn-sm bg-blue-600 text-white hover:bg-blue-700" onClick={() => setCopilot(true)}><Bot className="h-3.5 w-3.5" /> Copilot</button>
            <button className="btn-primary btn-sm" onClick={() => setEncounter(true)}><FilePlus2 className="h-3.5 w-3.5" /> New visit</button>
          </>
        )}
      />
      {encounter && <EncounterModal patientId={id} onClose={() => setEncounter(false)} onSaved={() => { setEncounter(false); setKey((k) => k + 1); }} />}
      {copilot && (
        <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col bg-white shadow-2xl">
          <button className="absolute top-3 right-3 z-10 rounded-lg p-1.5 text-slate-500 hover:bg-white" onClick={() => setCopilot(false)} aria-label="Close copilot"><X className="h-5 w-5" /></button>
          <ChatPanel
            className="h-full rounded-none border-0"
            endpoint={`/patients/${id}/chat`}
            title="Clinical Copilot"
            subtitle="Grounded in this patient's record"
            greeting="I've reviewed this patient's record across all hospitals. Ask me about history, labs, medications, or check a drug before prescribing (e.g. “prescribe amoxicillin”)."
            suggestions={['Summarize history', 'Current medications', 'Recent labs', 'Allergies', 'Risk assessment', 'prescribe ibuprofen']}
          />
        </div>
      )}
    </div>
  );
}
