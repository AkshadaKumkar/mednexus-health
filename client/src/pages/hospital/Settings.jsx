import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, Save, ShieldCheck, FileText, Upload, ExternalLink, Phone, Mail, MapPin, BadgeCheck } from 'lucide-react';
import { api, openBlob } from '../../lib/api';
import { useFetch, fmtDate, fileSize } from '../../lib/utils';
import { PageHeader, PageLoader, Field, Alert } from '../../components/ui';

const HOSPITAL_SERVICES = ['Emergency', 'ICU', 'Lab', 'X-Ray', 'Pharmacy', 'Operation Theatre', 'Maternity', 'Ambulance'];

export default function HospitalSettings() {
  const { data, reload } = useFetch('/hospital/profile');
  const [services, setServices] = useState(null);
  const [privacy, setPrivacy] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setServices(data.services?.length ? data.services : []);
    setPrivacy(!!data.privacy?.doctor_view_phone);
  }, [data]);

  if (!data || !services || privacy === null) return <PageLoader />;

  const saveServices = async () => {
    if (!services.length) return toast.error('Enable at least one service');
    setBusy(true);
    try {
      await api.put('/hospital/services', { services });
      toast.success('Services updated');
      reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const savePrivacy = async (value) => {
    setPrivacy(value);
    setBusy(true);
    try {
      await api.put('/hospital/privacy', { doctor_view_phone: value });
      toast.success('Privacy setting saved');
      reload();
    } catch (e) {
      setPrivacy(!value);
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Settings & Privacy" subtitle="Hospital profile, services and role-based visibility" icon={Building2} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card space-y-4 p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white"><Building2 className="h-5 w-5" /></div>
            <div>
              <p className="font-bold text-slate-900">{data.name}</p>
              <p className="text-xs text-slate-500">{data.type}</p>
            </div>
          </div>
          <div className="space-y-2 text-sm text-slate-600">
            <p className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-teal-600" /> Hospital ID <span className="font-mono font-semibold text-slate-800">{data.code}</span></p>
            <p className="flex items-center gap-2"><FileText className="h-4 w-4 text-slate-400" /> License / reg. no. <span className="font-mono text-slate-800">{data.reg_no}</span></p>
            <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-slate-400" /> {data.address}, {data.city}, {data.state}</p>
            <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" /> {data.phone}</p>
            <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" /> {data.email}</p>
          </div>
          <Alert tone="blue">Staff sign in with this Hospital ID or the license number, or the admin email.</Alert>
        </div>

        <div className="card space-y-4 p-6">
          <h3 className="font-semibold text-slate-900">Services</h3>
          <p className="text-xs text-slate-500">Patients and the network see only the services you enable.</p>
          <div className="flex flex-wrap gap-2">
            {HOSPITAL_SERVICES.map((s) => {
              const on = services.includes(s);
              return (
                <button key={s} type="button" onClick={() => setServices(on ? services.filter((x) => x !== s) : [...services, s])} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? 'border-teal-500 bg-teal-50 text-teal-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                  {s}
                </button>
              );
            })}
          </div>
          <button className="btn-primary w-full" onClick={saveServices} disabled={busy}><Save className="h-4 w-4" /> Save services</button>

          <hr className="border-slate-100" />
          <h3 className="flex items-center gap-2 font-semibold text-slate-900"><ShieldCheck className="h-4 w-4 text-teal-600" /> Role view controls</h3>
          <button type="button" onClick={() => savePrivacy(!privacy)} className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition ${privacy ? 'border-teal-300 bg-teal-50/40' : 'border-slate-200'}`}>
            <div>
              <p className="text-sm font-semibold text-slate-900">Doctors can view patient mobile</p>
              <p className="mt-0.5 text-xs text-slate-500">When off, doctors in this hospital see records without the patient's phone number.</p>
            </div>
            <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${privacy ? 'bg-teal-500' : 'bg-slate-300'}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${privacy ? 'left-[22px]' : 'left-0.5'}`} />
            </span>
          </button>
        </div>

        <LicenseDocs data={data} reload={reload} />
      </div>
    </div>
  );
}

function LicenseDocs({ data, reload }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const docs = data.documents || [];

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error('File exceeds the 10 MB limit');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', title || file.name);
      await api.post('/hospital/documents', fd);
      toast.success('Document uploaded');
      setTitle('');
      reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-4 p-6">
      <h3 className="font-semibold text-slate-900">License & documents</h3>
      <p className="text-xs text-slate-500">Encrypted at rest. The network administrator can review these during verification.</p>
      <Field label="Document title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hospital license 2026" /></Field>
      <button type="button" className="btn-secondary w-full" onClick={() => ref.current?.click()} disabled={busy}><Upload className="h-4 w-4" /> {busy ? 'Uploading…' : 'Upload document'}</button>
      <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={upload} />
      <div className="space-y-2">
        {docs.length === 0 && <p className="text-sm text-slate-500">No documents uploaded yet.</p>}
        {docs.map((d, i) => (
          <button key={d.id} onClick={() => openBlob(`/hospital/documents/${d.id}`, d.filename).catch((err) => toast.error(err.message))} className="flex w-full items-center gap-3 rounded-lg border border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50">
            <span className="w-5 shrink-0 text-xs font-semibold text-slate-400">{i + 1}.</span>
            <FileText className="h-4 w-4 shrink-0 text-sky-600" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-800">{d.title}</span>
              <span className="block text-xs text-slate-500">{fmtDate(d.created_at)} · {fileSize(d.size)}</span>
            </span>
            <ExternalLink className="h-4 w-4 text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  );
}