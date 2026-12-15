import { QrCode, ShieldCheck, Siren, Info, Upload, Phone, Mail, MapPin, CalendarDays, Droplet, HeartPulse, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, PageLoader, Alert, Badge } from '../../components/ui';
import HealthCard from '../../components/HealthCard';

export default function PatientCard() {
  const { data: p } = useFetch('/patients/me');
  if (!p) return <PageLoader />;
  const details = [
    [UserRound, 'Full name', p.name],
    [Phone, 'Mobile', p.phone],
    [Mail, 'Email', p.email],
    [CalendarDays, 'Date of birth', p.dob ? fmtDate(p.dob) : '—'],
    [UserRound, 'Gender', p.gender],
    [Droplet, 'Blood group', p.blood_group],
    [MapPin, 'City / State', [p.city, p.state].filter(Boolean).join(', ') || '—'],
    [HeartPulse, 'Height', p.height_cm ? `${p.height_cm} cm` : '—'],
    [Phone, 'Emergency contact', p.emergency_phone ? `${p.emergency_name || ''}${p.emergency_relation ? ` (${p.emergency_relation})` : ''} · ${p.emergency_phone}` : '—'],
  ];
  return (
    <div>
      <PageHeader
        title="Digital Health Card"
        subtitle="Your health card, registered details and documents — all in one place"
        icon={QrCode}
        actions={<Link to="/patient/documents" className="btn-primary"><Upload className="h-4 w-4" /> Upload document</Link>}
      />
      <div className="grid items-start gap-8 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <HealthCard patient={p} />
        </div>
        <div className="no-print space-y-4 xl:col-span-2">
          <div className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {p.photo ? (
                  <img src={p.photo} alt={`${p.name} photo`} className="h-12 w-12 rounded-full object-cover ring-2 ring-sky-100" />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-sky-600"><UserRound className="h-6 w-6" /></span>
                )}
                <div>
                  <h3 className="font-semibold text-slate-900">{p.name}</h3>
                  <p className="font-mono text-xs text-sky-700">{p.health_id}</p>
                </div>
              </div>
              {p.organ_donor ? <Badge tone="teal">Organ donor</Badge> : null}
            </div>
            <dl className="mt-4 divide-y divide-slate-100">
              {details.map(([Icon, label, value]) => (
                <div key={label} className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="flex items-center gap-2 text-xs font-medium text-slate-500"><Icon className="h-3.5 w-3.5 text-slate-400" /> {label}</dt>
                  <dd className="text-right text-sm font-semibold text-slate-800 break-words">{value || '—'}</dd>
                </div>
              ))}
            </dl>
          </div>
          <Alert tone="blue" icon={ShieldCheck} title="Your QR contains no medical data">
            It only identifies your card. Lost your card? <Link to="/patient/profile" className="font-semibold underline">Reissue it</Link> to invalidate the old QR.
          </Alert>
          <Alert tone={p.emergency_public ? 'green' : 'amber'} icon={Siren} title={p.emergency_public ? 'Emergency profile is ON' : 'Emergency profile is OFF'}>
            {p.emergency_public
              ? 'First responders who scan your card can see blood group, allergies, chronic conditions, medications and your emergency contact.'
              : 'Turn this on so first responders can see life-saving information if you cannot speak.'}{' '}
            <Link to="/patient/profile" className="font-semibold underline">Change</Link>
          </Alert>
          <div className="card p-5">
            <h3 className="flex items-center gap-2 font-semibold text-slate-900"><Info className="h-4 w-4 text-sky-600" /> How it works</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
              <li>The doctor scans the QR or types your Health ID <b className="font-mono">{p.health_id}</b>.</li>
              <li>They send an access request — you approve it in the app, or tell them a one-time share code.</li>
              <li>Only then can they view your records. Every view is logged.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
