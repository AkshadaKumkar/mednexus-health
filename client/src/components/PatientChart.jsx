import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts';
import {
  LayoutDashboard, Stethoscope, Pill, AlertTriangle, FlaskConical, Syringe, FileText, Plus, Eye, BadgeCheck, Upload,
  Droplet, Phone, MapPin, Fingerprint, Clock, Building2, Trash2, CircleSlash, CheckCircle2, Download, ShieldAlert, Activity,
  ClipboardList, Scale, Send, FileCheck2, Pencil,
} from 'lucide-react';
import { api, openBlob } from '../lib/api';
import { useFetch, fmtDate, fileSize, titleCase } from '../lib/utils';
import { PageLoader, Tabs, Badge, StatusBadge, Empty, Modal, Field, Avatar, Alert } from './ui';
import AISummary from './AISummary';
import VisitCalendar from './VisitCalendar';
import { AddItemModal } from './RecordForms';

export default function PatientChart({ patientId, role, headerActions }) {
  const { data: rec, error, loading, reload } = useFetch(`/patients/${patientId}/record`);
  const [tab, setTab] = useState('overview');
  const [adding, setAdding] = useState(null);
  const isDoctor = role === 'doctor';
  const isClinician = isDoctor || role === 'hospital';
  const canEdit = isClinician || role === 'patient';

  if (loading && !rec) return <PageLoader />;
  if (error) return <Alert tone="red" icon={ShieldAlert} title="Access unavailable">{error.message}</Alert>;

  const p = rec.patient;
  const activeMeds = rec.medications.filter((m) => m.status === 'active');
  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'visits', label: 'Visits', icon: Stethoscope, count: rec.encounters.length },
    { id: 'meds', label: 'Medications', icon: Pill, count: activeMeds.length },
    { id: 'problems', label: 'Conditions & Allergies', icon: AlertTriangle, count: rec.conditions.length + rec.allergies.length },
    { id: 'labs', label: 'Lab Results', icon: FlaskConical, count: rec.labs.length },
    { id: 'tests', label: 'Test Requests', icon: ClipboardList, count: (rec.test_requests || []).filter((t) => !['completed', 'rejected'].includes(t.status)).length },
    { id: 'history', label: 'Vaccines & Procedures', icon: Syringe },
    { id: 'docs', label: 'Documents', icon: FileText, count: rec.documents.length },
  ];
  const addBtn = (type, label) => (
    <button className="btn-secondary btn-sm" onClick={() => setAdding(type)}><Plus className="h-3.5 w-3.5" /> {label}</button>
  );

  return (
    <div className="space-y-5">
      {rec.access.mode === 'emergency' && (
        <Alert tone="red" icon={ShieldAlert} title="Emergency (break-glass) access active">
          Every action is logged and the patient has been notified. Access expires {fmtDate(rec.access.expires_at)}.
        </Alert>
      )}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-4 bg-gradient-to-r from-sky-100 via-blue-50 to-blue-100 p-5 text-slate-900 md:flex-row md:items-center">
          {p.photo ? (
            <img src={p.photo} alt={`${p.name} photo`} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white" />
          ) : (
            <Avatar name={p.name} className="h-14 w-14 text-lg" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">{p.name}</h2>
              {rec.allergies.some((a) => a.severity === 'severe') && <Badge tone="red" icon={AlertTriangle}>Severe allergy</Badge>}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
              <span className="flex items-center gap-1.5 font-mono text-blue-700"><Fingerprint className="h-4 w-4" />{p.health_id}</span>
              <span>{p.age} yrs · {p.gender}</span>
              <span className="flex items-center gap-1"><Droplet className="h-4 w-4 text-rose-500" />{p.blood_group || '—'}</span>
              {p.city && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{p.city}</span>}
              {p.weight_kg && <span className="flex items-center gap-1"><Scale className="h-4 w-4" />{p.weight_kg} kg</span>}
              {p.phone && <a href={`tel:${p.phone}`} className="flex items-center gap-1 font-semibold text-teal-700 hover:underline"><Phone className="h-4 w-4" />{p.phone}</a>}
              {p.emergency_phone && <span className="flex items-center gap-1"><Phone className="h-4 w-4" />{p.emergency_name} ({p.emergency_relation}) {p.emergency_phone}</span>}
            </div>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            {headerActions?.(rec, reload)}
            <button className="btn btn-sm bg-white text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50" onClick={() => openBlob(`/patients/${patientId}/fhir`, `${p.health_id}-fhir.json`, true).catch((e) => toast.error(e.message))}>
              <Download className="h-3.5 w-3.5" /> FHIR export
            </button>
          </div>
        </div>
        <div className="px-5 pt-2"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>
        <div className="p-5">
          {tab === 'overview' && <Overview rec={rec} patientId={patientId} />}
          {tab === 'visits' && <Visits encounters={rec.encounters} />}
          {tab === 'meds' && (
            <Section title="Medications" action={canEdit && addBtn('medications', 'Add medication')}>
              <ItemTable
                rows={rec.medications}
                type="medications"
                patientId={patientId}
                role={role}
                reload={reload}
                cols={[
                  ['Medicine', (m) => <div><p className="font-semibold text-slate-800">{m.name} <span className="font-normal text-slate-500">{m.dosage}</span></p><p className="text-xs text-slate-500">{[m.frequency, m.duration, m.route, m.instructions].filter(Boolean).join(' · ')}</p></div>],
                  ['Status', (m) => <StatusBadge status={m.status} />],
                  ['Since', (m) => fmtDate(m.start_date)],
                ]}
                doctorActions={(m) => m.status === 'active' && <RowBtn icon={CircleSlash} label="Stop" onClick={() => patchItem(patientId, 'medications', m.id, { status: 'stopped', end_date: new Date().toISOString().slice(0, 10) }, reload)} />}
              />
            </Section>
          )}
          {tab === 'problems' && (
            <div className="space-y-8">
              <Section title="Allergies" action={canEdit && addBtn('allergies', 'Add allergy')}>
                <ItemTable rows={rec.allergies} type="allergies" patientId={patientId} role={role} reload={reload}
                  cols={[['Substance', (a) => <span className="font-semibold">{a.substance}</span>], ['Reaction', (a) => a.reaction || '—'], ['Severity', (a) => <StatusBadge status={a.severity} />]]} />
              </Section>
              <Section title="Conditions" action={canEdit && addBtn('conditions', 'Add condition')}>
                <ItemTable rows={rec.conditions} type="conditions" patientId={patientId} role={role} reload={reload}
                  cols={[
                    ['Condition', (c) => <div><p className="font-semibold">{c.name}</p>{c.icd_code && <p className="font-mono text-xs text-slate-500">ICD-10 {c.icd_code}</p>}</div>],
                    ['Status', (c) => <div className="flex gap-1"><StatusBadge status={c.status} />{c.chronic ? <Badge tone="violet">chronic</Badge> : null}</div>],
                    ['Onset', (c) => fmtDate(c.onset_date)],
                  ]}
                  doctorActions={(c) => c.status === 'active' && <RowBtn icon={CheckCircle2} label="Resolve" onClick={() => patchItem(patientId, 'conditions', c.id, { status: 'resolved' }, reload)} />}
                />
              </Section>
            </div>
          )}
          {tab === 'labs' && <Labs labs={rec.labs} action={isClinician && addBtn('labs', 'Add result')} patientId={patientId} role={role} reload={reload} />}
          {tab === 'tests' && <Tests rec={rec} patientId={patientId} role={role} reload={reload} />}
          {tab === 'history' && (
            <div className="space-y-8">
              <Section title="Immunizations" action={canEdit && addBtn('immunizations', 'Add vaccine')}>
                <ItemTable rows={rec.immunizations} type="immunizations" patientId={patientId} role={role} reload={reload}
                  cols={[['Vaccine', (i) => <span className="font-semibold">{i.vaccine}</span>], ['Dose', (i) => i.dose || '—'], ['Date', (i) => fmtDate(i.date)]]} />
              </Section>
              <Section title="Procedures & surgeries" action={canEdit && addBtn('procedures', 'Add procedure')}>
                <ItemTable rows={rec.procedures} type="procedures" patientId={patientId} role={role} reload={reload}
                  cols={[['Procedure', (i) => <div><p className="font-semibold">{i.name}</p>{i.notes && <p className="text-xs text-slate-500">{i.notes}</p>}</div>], ['Date', (i) => fmtDate(i.date)]]} />
              </Section>
            </div>
          )}
          {tab === 'docs' && <Documents docs={rec.documents} patientId={patientId} role={role} reload={reload} />}
        </div>
      </div>
      <AddItemModal open={!!adding} type={adding} onClose={() => setAdding(null)} patientId={patientId} onSaved={reload} isClinician={isClinician} />
    </div>
  );
}

async function patchItem(pid, type, id, body, reload) {
  try {
    await api.patch(`/patients/${pid}/items/${type}/${id}`, body);
    toast.success('Updated');
    reload();
  } catch (e) {
    toast.error(e.message);
  }
}

function RowBtn({ icon: Icon, label, onClick, tone = 'text-slate-600 hover:bg-slate-100' }) {
  return <button onClick={onClick} className={clsx('inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold', tone)}><Icon className="h-3.5 w-3.5" />{label}</button>;
}

function Section({ title, action, children }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-slate-800">{title}</h3>
        {action}
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200">{children}</div>
    </div>
  );
}

function Provenance({ item }) {
  return (
    <div className="text-xs">
      {item.verified ? <Badge tone="green" icon={BadgeCheck}>Verified</Badge> : <Badge tone="amber">Self-reported</Badge>}
      <p className="mt-1 text-slate-500">{item.added_by_name ? `${item.added_by_role === 'doctor' ? 'Dr. ' : ''}${item.added_by_name}` : 'System'}{item.hospital_name ? ` · ${item.hospital_name}` : ''}</p>
    </div>
  );
}

function ItemTable({ rows, cols, type, patientId, role, reload, doctorActions }) {
  const [editing, setEditing] = useState(null);
  const isClinician = role === 'doctor' || role === 'hospital';
  if (!rows.length) return <Empty title="No entries" />;
  const del = async (id) => {
    if (!confirm(isClinician ? 'Delete this record entry? This cannot be undone.' : 'Delete this self-reported entry?')) return;
    try {
      await api.del(`/patients/${patientId}/items/${type}/${id}`);
      toast.success('Deleted');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50"><tr><th className="th w-14">Sr. No.</th>{cols.map(([h]) => <th key={h} className="th">{h}</th>)}<th className="th">Source</th><th className="th no-print" /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.id} className={clsx(r.status && ['resolved', 'stopped', 'completed'].includes(r.status) && 'opacity-60')}>
                <td className="td w-14 font-semibold text-slate-500">{i + 1}</td>
                {cols.map(([h, fn]) => <td key={h} className="td">{fn(r)}</td>)}
                <td className="td"><Provenance item={r} /></td>
                <td className="td no-print text-right whitespace-nowrap">
                  {isClinician && !r.verified && <RowBtn icon={BadgeCheck} label="Verify" tone="text-emerald-700 hover:bg-emerald-50" onClick={() => patchItem(patientId, type, r.id, { verify: true }, reload)} />}
                  {isClinician && doctorActions?.(r)}
                  {isClinician && <RowBtn icon={Pencil} label="Edit" onClick={() => setEditing(r)} />}
                  {(role === 'hospital' || (role === 'patient' && !r.verified)) && <RowBtn icon={Trash2} label="Delete" tone="text-rose-600 hover:bg-rose-50" onClick={() => del(r.id)} />}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isClinician && <AddItemModal key={editing?.id || 'new'} open={!!editing} type={type} editing={editing} onClose={() => setEditing(null)} patientId={patientId} onSaved={reload} isClinician />}
    </>
  );
}

function Overview({ rec, patientId }) {
  const series = useMemo(
    () => rec.encounters.filter((e) => e.vitals?.bp_sys).slice().reverse().map((e) => ({ date: e.date.slice(5), systolic: e.vitals.bp_sys, diastolic: e.vitals.bp_dia, glucose: e.vitals.glucose, pulse: e.vitals.pulse, weight: e.vitals.weight })),
    [rec]
  );
  const activeConds = rec.conditions.filter((c) => c.status === 'active');
  const activeMeds = rec.medications.filter((m) => m.status === 'active');
  const hospitals = [...new Set(rec.encounters.map((e) => e.hospital_name).filter(Boolean))];
  return (
    <div className="space-y-5">
      <AISummary patientId={patientId} />
      <div className="rounded-xl border border-slate-200 p-4">
        <VisitCalendar encounters={rec.encounters} title="Clinic visits" subtitle="Days this patient visited a hospital or clinic — click a highlighted day for details." />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 p-4 lg:col-span-2">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><Activity className="h-4 w-4 text-sky-600" /> Vitals trend</p>
          {series.length ? (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={series} margin={{ left: -20, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={130} stroke="#f43f5e" strokeDasharray="4 4" />
                <Line type="monotone" dataKey="systolic" stroke="#0a6ebd" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="diastolic" stroke="#14b8a6" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="glucose" stroke="#4fa3db" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : <Empty title="No vitals recorded" />}
          {series.some((s) => s.weight) && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><Scale className="h-4 w-4 text-teal-600" /> Weight trend</p>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart data={series.filter((s) => s.weight)} margin={{ left: -20, right: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" fontSize={11} />
                  <YAxis fontSize={11} domain={['auto', 'auto']} unit=" kg" />
                  <Tooltip />
                  <Line type="monotone" dataKey="weight" stroke="#14b8a6" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
        <div className="space-y-3">
          <MiniList title="Active conditions" items={activeConds.map((c) => c.name)} tone="violet" />
          <MiniList title="Allergies" items={rec.allergies.map((a) => `${a.substance} (${a.severity})`)} tone="red" empty="NKDA" />
          <MiniList title="Active medications" items={activeMeds.map((m) => `${m.name} ${m.dosage || ''}`)} tone="blue" />
          <MiniList title="Care network" items={hospitals} tone="teal" icon={Building2} />
        </div>
      </div>
    </div>
  );
}

function MiniList({ title, items, tone, empty = 'None', icon }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
      <div className="flex flex-wrap gap-1.5">{items.length ? items.map((i) => <Badge key={i} tone={tone} icon={icon}>{i}</Badge>) : <span className="text-sm text-slate-400">{empty}</span>}</div>
    </div>
  );
}

function Visits({ encounters }) {
  if (!encounters.length) return <Empty title="No visits recorded" />;
  const tone = { Emergency: 'red', IPD: 'violet', OPD: 'blue', 'Follow-up': 'teal' };
  return (
    <ol className="relative space-y-5 border-l-2 border-slate-200 pl-6">
      {encounters.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute top-1.5 -left-[33px] h-4 w-4 rounded-full border-4 border-white bg-sky-500 shadow" />
          <div className="rounded-xl border border-slate-200 p-4 transition hover:shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={tone[e.type] || 'slate'}>{e.type}</Badge>
                <span className="text-sm font-semibold text-slate-900">{e.diagnosis || e.chief_complaint}</span>
              </div>
              <span className="flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" />{fmtDate(e.date)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">{e.doctor_name ? `Dr. ${e.doctor_name}${e.specialization ? ` · ${e.specialization}` : ''}` : 'Hospital desk'} · <b>{e.hospital_name || 'MedNexus'}</b></p>
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <p><span className="text-slate-500">Complaint:</span> {e.chief_complaint}</p>
              {e.symptoms && <p><span className="text-slate-500">Symptoms:</span> {e.symptoms}</p>}
            </div>
            {e.notes && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{e.notes}</p>}
            {e.vitals && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {e.vitals.bp_sys && <Badge tone={e.vitals.bp_sys >= 140 ? 'red' : 'slate'}>BP {e.vitals.bp_sys}/{e.vitals.bp_dia}</Badge>}
                {e.vitals.pulse && <Badge>Pulse {e.vitals.pulse}</Badge>}
                {e.vitals.spo2 && <Badge tone={e.vitals.spo2 < 94 ? 'red' : 'slate'}>SpO₂ {e.vitals.spo2}%</Badge>}
                {e.vitals.temp && <Badge tone={e.vitals.temp >= 100 ? 'amber' : 'slate'}>{e.vitals.temp}°F</Badge>}
                {e.vitals.glucose && <Badge tone={e.vitals.glucose >= 180 ? 'amber' : 'slate'}>Glucose {e.vitals.glucose}</Badge>}
                {e.vitals.weight && <Badge>{e.vitals.weight} kg</Badge>}
              </div>
            )}
            {e.follow_up_date && <p className="mt-2 text-xs font-semibold text-teal-700">Follow-up: {fmtDate(e.follow_up_date)}</p>}
            {e.hash && <p className="mt-2 truncate font-mono text-[10px] text-slate-400" title="Tamper-evident record hash (chained to previous visit)">#{e.hash}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Labs({ labs, action, patientId, role, reload }) {
  const tests = [...new Set(labs.map((l) => l.test_name))];
  const [test, setTest] = useState(tests[0]);
  const series = labs.filter((l) => l.test_name === test && l.value != null).slice().reverse().map((l) => ({ date: l.date, value: l.value, low: l.ref_low, high: l.ref_high }));
  return (
    <div className="space-y-5">
      {series.length > 1 && (
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-800">Trend</p>
            <select className="input w-auto" value={test} onChange={(e) => setTest(e.target.value)}>{tests.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={series} margin={{ left: -20, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis fontSize={11} domain={['auto', 'auto']} />
              <Tooltip />
              {series[0].high != null && <ReferenceLine y={series[0].high} stroke="#f43f5e" strokeDasharray="4 4" label={{ value: 'upper', fontSize: 10, fill: '#f43f5e' }} />}
              <Line type="monotone" dataKey="value" stroke="#0a6ebd" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <Section title="All results" action={action}>
        <ItemTable rows={labs} type="labs" patientId={patientId} role={role} reload={reload}
          cols={[
            ['Test', (l) => <span className="font-semibold">{l.test_name}</span>],
            ['Result', (l) => <span className={clsx('font-mono', l.flag !== 'normal' && 'font-bold text-rose-600')}>{l.value ?? l.value_text} {l.unit}</span>],
            ['Reference', (l) => (l.ref_low != null || l.ref_high != null ? `${l.ref_low ?? ''} – ${l.ref_high ?? ''}` : '—')],
            ['Flag', (l) => <StatusBadge status={l.flag} />],
            ['Date', (l) => fmtDate(l.date)],
          ]} />
      </Section>
    </div>
  );
}

const LAB_SERVICES = ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'];

function Tests({ rec, patientId, role, reload }) {
  const canOrder = role === 'doctor' || role === 'hospital';
  const [open, setOpen] = useState(false);
  const [labs, setLabs] = useState([]);
  const [labsLoading, setLabsLoading] = useState(false);
  const [f, setF] = useState({ test_type: LAB_SERVICES[0], lab_id: '', prescription_text: '' });
  const [busy, setBusy] = useState(false);
  const rows = rec.test_requests || [];
  const docs = rec.documents || [];
  const availableLabs = labs.filter((l) => (l.services?.length ? l.services : LAB_SERVICES).includes(f.test_type));

  useEffect(() => {
    if (!open) return;
    if (availableLabs.some((l) => String(l.id) === String(f.lab_id))) return;
    setF((prev) => ({ ...prev, lab_id: availableLabs[0] ? String(availableLabs[0].id) : '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, labs, f.test_type, f.lab_id]);

  const openOrder = async () => {
    setOpen(true);
    setLabsLoading(true);
    try {
      setLabs(await api.get('/labs'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLabsLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!f.lab_id) return toast.error('Select a laboratory');
    const selected = availableLabs.find((l) => String(l.id) === String(f.lab_id));
    setBusy(true);
    try {
      await api.post(role === 'hospital' ? '/hospital/test-requests' : '/doctor/test-requests', {
        patient_id: patientId, lab_id: Number(f.lab_id), test_type: f.test_type, prescription_text: f.prescription_text,
      });
      toast.success(`Test request sent to ${selected?.name || 'the selected laboratory'}`);
      setOpen(false);
      setF({ test_type: LAB_SERVICES[0], lab_id: '', prescription_text: '' });
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Tests ordered by doctors and sent to the selected laboratory.</p>
        {canOrder && <button className="btn-primary btn-sm" onClick={openOrder}><Send className="h-3.5 w-3.5" /> Order test</button>}
      </div>
      {rows.length === 0 ? <Empty title="No test requests" text="Tests ordered for this patient will appear here." icon={ClipboardList} /> : rows.map((t) => {
        const report = docs.find((d) => d.id === t.report_document_id);
        return (
          <div key={t.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">{t.test_type}</span>
                <StatusBadge status={t.status} />
              </div>
              <span className="text-xs text-slate-500">{fmtDate(t.created_at)}</span>
            </div>
            <p className="mt-2 text-sm text-slate-700">{t.prescription_text}</p>
            <p className="mt-2 text-xs text-slate-500">
              Ordered by {t.doctor_name ? `Dr. ${t.doctor_name}` : t.doctor_id ? 'a doctor' : 'hospital front desk'}{t.doctor_specialization ? ` · ${t.doctor_specialization}` : ''}
              {t.lab_name ? ` · ${t.lab_name}` : ''}
            </p>
            {t.status === 'rejected' && t.rejection_reason && <p className="mt-1 text-xs font-medium text-rose-600">Rejected by lab: {t.rejection_reason}</p>}
            {report && (
              <button className="btn-ghost btn-sm mt-2 text-sky-700" onClick={() => openBlob(`/documents/${report.id}`, report.filename).catch((e) => toast.error(e.message))}>
                <FileCheck2 className="h-3.5 w-3.5" /> View report — {report.title}
              </button>
            )}
          </div>
        );
      })}
      <Modal open={open} onClose={() => setOpen(false)} title="Order a lab test">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Test type">
            <select className="input" value={f.test_type} onChange={(e) => setF({ ...f, test_type: e.target.value })}>
              {LAB_SERVICES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Laboratory" hint={labsLoading ? 'Loading laboratories…' : availableLabs.length ? 'The request will go only to the selected laboratory.' : 'No active laboratory offers this test right now.'}>
            <select className="input" required value={f.lab_id} disabled={labsLoading || availableLabs.length === 0} onChange={(e) => setF({ ...f, lab_id: e.target.value })}>
              {availableLabs.length === 0 && <option value="">No laboratory available</option>}
              {availableLabs.map((l) => <option key={l.id} value={l.id}>{l.name}{l.city ? ` — ${l.city}` : ''}</option>)}
            </select>
          </Field>
          <Field label="Prescription / instructions" hint="Visible to the lab and the patient.">
            <textarea className="input min-h-24" required minLength={3} value={f.prescription_text} onChange={(e) => setF({ ...f, prescription_text: e.target.value })} placeholder="e.g. CBC, LFT and Thyroid profile. Fasting sample preferred." />
          </Field>
          <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={busy || labsLoading || !f.lab_id}>{busy ? 'Sending…' : 'Send to lab'}</button></div>
        </form>
      </Modal>
    </div>
  );
}

export function Documents({ docs, patientId, role, reload }) {
  const isClinician = role === 'doctor' || role === 'hospital';
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'lab_report', doc_date: '' });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [ef, setEf] = useState({ title: '', category: 'lab_report', doc_date: '' });
  const [eBusy, setEBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!file) return toast.error('Choose a file');
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => v && fd.append(k, v));
    fd.append('file', file);
    setBusy(true);
    try {
      await api.post(`/patients/${patientId}/documents`, fd);
      toast.success('Document uploaded & encrypted');
      setOpen(false);
      setForm({ title: '', category: 'lab_report', doc_date: '' });
      setFile(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const verify = async (id) => {
    try {
      await api.post(`/documents/${id}/verify`);
      toast.success('Document verified');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  const openEdit = (d) => {
    setEditing(d);
    setEf({ title: d.title || '', category: d.category || 'other', doc_date: d.doc_date || '' });
  };
  const saveEdit = async (e) => {
    e.preventDefault();
    setEBusy(true);
    try {
      await api.patch(`/documents/${editing.id}`, ef);
      toast.success('Document updated');
      setEditing(null);
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setEBusy(false);
    }
  };
  const removeDoc = async (d) => {
    if (!confirm(`Delete document "${d.title}"? This removes the encrypted file permanently.`)) return;
    try {
      await api.del(`/documents/${d.id}`);
      toast.success('Document deleted');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-slate-500">Files are encrypted with AES-256-GCM and integrity-checked (SHA-256) on every access.</p>
        <button className="btn-primary btn-sm" onClick={() => setOpen(true)}><Upload className="h-3.5 w-3.5" /> Upload</button>
      </div>
      {docs.length === 0 ? <Empty title="No documents" text="Upload lab reports, prescriptions, scans or discharge summaries." icon={FileText} /> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((d) => (
            <div key={d.id} className="flex flex-col rounded-xl border border-slate-200 p-4 transition hover:shadow-md">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600"><FileText className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-800">{d.title}</p>
                  <p className="text-xs text-slate-500">{titleCase(d.category)} · {fileSize(d.size)} · {fmtDate(d.doc_date || d.created_at)}</p>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">By {d.uploaded_by_role === 'doctor' ? 'Dr. ' : ''}{d.uploaded_by_name}{d.hospital_name ? ` · ${d.hospital_name}` : ''}</p>
              <div className="mt-3 flex items-center justify-between">
                {d.verified ? <Badge tone="green" icon={BadgeCheck}>Verified{d.verified_by_name ? ` · ${d.verified_by_role === 'doctor' ? 'Dr. ' : ''}${d.verified_by_name}` : ''}</Badge> : <Badge tone="amber">Pending verification</Badge>}
                <div className="flex flex-wrap gap-1">
                  {isClinician && !d.verified && <RowBtn icon={BadgeCheck} label="Verify" tone="text-emerald-700 hover:bg-emerald-50" onClick={() => verify(d.id)} />}
                  {isClinician && <RowBtn icon={Pencil} label="Edit" onClick={() => openEdit(d)} />}
                  {isClinician && <RowBtn icon={Trash2} label="Delete" tone="text-rose-600 hover:bg-rose-50" onClick={() => removeDoc(d)} />}
                  <RowBtn icon={Eye} label="View" tone="text-sky-700 hover:bg-sky-50" onClick={() => openBlob(`/documents/${d.id}`).catch((e) => toast.error(e.message))} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Upload medical document">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Title"><input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. CBC Report – Apollo Labs" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category">
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {['lab_report', 'prescription', 'imaging', 'discharge_summary', 'insurance', 'other'].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
              </select>
            </Field>
            <Field label="Report date"><input type="date" className="input" value={form.doc_date} onChange={(e) => setForm({ ...form, doc_date: e.target.value })} /></Field>
          </div>
          <Field label="File (PDF / JPG / PNG, max 10 MB)">
            <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="input file:mr-3 file:rounded-md file:border-0 file:bg-sky-50 file:px-3 file:py-1 file:text-sky-700" onChange={(e) => setFile(e.target.files[0])} />
          </Field>
          {role === 'patient' && <p className="text-xs text-slate-500">Uploaded documents stay "pending verification" until a treating doctor reviews them.</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" disabled={busy}>{busy ? 'Encrypting…' : 'Upload'}</button>
          </div>
        </form>
      </Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit document details" size="sm">
        {editing && (
          <form onSubmit={saveEdit} className="space-y-4">
            <Field label="Title"><input className="input" required value={ef.title} onChange={(e) => setEf({ ...ef, title: e.target.value })} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <select className="input" value={ef.category} onChange={(e) => setEf({ ...ef, category: e.target.value })}>
                  {['lab_report', 'prescription', 'imaging', 'discharge_summary', 'insurance', 'other'].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
                </select>
              </Field>
              <Field label="Report date"><input type="date" className="input" value={ef.doc_date} onChange={(e) => setEf({ ...ef, doc_date: e.target.value })} /></Field>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn-primary" disabled={eBusy}>{eBusy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
