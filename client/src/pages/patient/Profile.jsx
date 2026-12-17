import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { UserCog, RefreshCw, Siren, HeartPulse, Camera, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useFetch } from '../../lib/utils';
import { PageHeader, PageLoader, Field, Alert, Avatar } from '../../components/ui';

const FIELDS = ['name', 'phone', 'photo', 'blood_group', 'address', 'city', 'state', 'height_cm', 'weight_kg', 'emergency_name', 'emergency_phone', 'emergency_relation', 'organ_donor', 'emergency_public'];

function toSquareJpeg(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 320;
      const g = c.getContext('2d');
      g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

export default function PatientProfile() {
  const { data, reload } = useFetch('/patients/me');
  const { refresh } = useAuth();
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (data) setF(Object.fromEntries(FIELDS.map((k) => [k, data[k] ?? ''])));
  }, [data]);

  if (!data || !f) return <PageLoader />;
  const bind = (k, extra = {}) => ({ className: 'input', value: f[k] ?? '', onChange: (e) => setF({ ...f, [k]: e.target.value }), ...extra });
  const toggle = (k) => setF({ ...f, [k]: !f[k] });

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file');
    try {
      const photo = await toSquareJpeg(file);
      setF((prev) => ({ ...prev, photo }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v === '' ? null : v]).filter(([k, v]) => !(['name', 'phone'].includes(k) && v == null)));
      body.organ_donor = !!f.organ_donor;
      body.emergency_public = !!f.emergency_public;
      await api.put('/patients/me', body);
      toast.success('Profile saved');
      reload();
      refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reissue = async () => {
    if (!confirm('Reissue your health card? The old QR code will stop working immediately.')) return;
    try {
      await api.post('/patients/me/regenerate-qr');
      toast.success('New health card issued');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <form onSubmit={save}>
      <PageHeader title="My Profile" subtitle={`Health ID ${data.health_id}`} icon={UserCog}
        actions={<><button type="button" className="btn-secondary" onClick={reissue}><RefreshCw className="h-4 w-4" /> Reissue card</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card space-y-5 p-6 lg:col-span-2">
          <div className="flex items-center gap-5">
            {f.photo ? (
              <img src={f.photo} alt="Profile" className="h-24 w-24 rounded-full object-cover ring-4 ring-sky-100" />
            ) : (
              <Avatar name={f.name} className="h-24 w-24 text-2xl" />
            )}
            <div>
              <p className="text-sm font-semibold text-slate-900">Patient photo</p>
              <p className="mt-0.5 text-xs text-slate-500">Appears on your health card and helps staff confirm your identity.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={() => fileRef.current?.click()}>
                  <Camera className="h-4 w-4" /> {f.photo ? 'Change photo' : 'Upload photo'}
                </button>
                {f.photo && (
                  <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => setF({ ...f, photo: '' })}>
                    <Trash2 className="h-4 w-4" /> Remove
                  </button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickPhoto} />
              <p className="mt-1.5 text-[11px] text-slate-400">Stored with your record after saving. Large photos are cropped and compressed automatically.</p>
            </div>
          </div>
          <h3 className="font-semibold text-slate-900">Personal details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name"><input required {...bind('name')} /></Field>
            <Field label="Mobile"><input required {...bind('phone')} /></Field>
            <Field label="Date of birth"><input className="input bg-slate-50" value={data.dob} disabled /></Field>
            <Field label="Gender"><input className="input bg-slate-50" value={data.gender} disabled /></Field>
            <Field label="Blood group">
              <select {...bind('blood_group')}>{['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b} value={b}>{b || 'Unknown'}</option>)}</select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Height (cm)"><input type="number" {...bind('height_cm')} /></Field>
              <Field label="Weight (kg)"><input type="number" step="0.1" {...bind('weight_kg')} /></Field>
            </div>
            <Field label="Address" className="sm:col-span-2"><input {...bind('address')} /></Field>
            <Field label="City"><input {...bind('city')} /></Field>
            <Field label="State"><input {...bind('state')} /></Field>
          </div>
          <h3 className="pt-2 font-semibold text-slate-900">Emergency contact</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name"><input {...bind('emergency_name')} /></Field>
            <Field label="Relation"><input {...bind('emergency_relation')} /></Field>
            <Field label="Phone"><input {...bind('emergency_phone')} /></Field>
          </div>
        </div>
        <div className="space-y-4">
          <Toggle on={!!f.emergency_public} onClick={() => toggle('emergency_public')} icon={Siren} title="Public emergency profile"
            text="Let anyone who scans your card (e.g. paramedics) see blood group, allergies, chronic conditions, medications and emergency contact. Each view is logged." />
          <Toggle on={!!f.organ_donor} onClick={() => toggle('organ_donor')} icon={HeartPulse} title="Organ donor" text="Show organ donor status on your health card." />
          <Alert tone="blue">Changes to emergency settings take effect after you save.</Alert>
        </div>
      </div>
    </form>
  );
}

function Toggle({ on, onClick, icon: Icon, title, text }) {
  return (
    <button type="button" onClick={onClick} className={`card flex w-full gap-4 p-5 text-left transition ${on ? 'ring-2 ring-teal-400' : ''}`}>
      <Icon className={`h-6 w-6 shrink-0 ${on ? 'text-teal-600' : 'text-slate-400'}`} />
      <div className="flex-1">
        <div className="flex items-center justify-between">
          <p className="font-semibold text-slate-900">{title}</p>
          <span className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-teal-500' : 'bg-slate-300'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">{text}</p>
      </div>
    </button>
  );
}
