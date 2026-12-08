import { QrCode, ShieldCheck, Siren, Info } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useFetch } from '../../lib/utils';
import { PageHeader, PageLoader, Alert } from '../../components/ui';
import HealthCard from '../../components/HealthCard';

export default function PatientCard() {
  const { data: p } = useFetch('/patients/me');
  if (!p) return <PageLoader />;
  return (
    <div>
      <PageHeader title="Digital Health Card" subtitle="Show this card at any MedNexus hospital" icon={QrCode} />
      <div className="grid items-start gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3"><HealthCard patient={p} /></div>
        <div className="no-print space-y-4 lg:col-span-2">
          <div className="card p-5">
            <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Info className="h-4 w-4 text-sky-600" /> How it works</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
              <li>The doctor scans the QR or types your Health ID <b className="font-mono">{p.health_id}</b>.</li>
              <li>They send an access request — you approve it in the app, or tell them a one-time share code.</li>
              <li>Only then can they view your records. Every view is logged.</li>
            </ol>
          </div>
          <Alert tone="blue" icon={ShieldCheck} title="Your QR contains no medical data">It only identifies your card. Lost your card? <Link to="/patient/profile" className="font-semibold underline">Reissue it</Link> to invalidate the old QR.</Alert>
          <Alert tone={p.emergency_public ? 'green' : 'amber'} icon={Siren} title={p.emergency_public ? 'Emergency profile is ON' : 'Emergency profile is OFF'}>
            {p.emergency_public
              ? 'First responders who scan your card can see blood group, allergies, chronic conditions, medications and your emergency contact.'
              : 'Turn this on so first responders can see life-saving information if you cannot speak.'}{' '}
            <Link to="/patient/profile" className="font-semibold underline">Change</Link>
          </Alert>
        </div>
      </div>
    </div>
  );
}
