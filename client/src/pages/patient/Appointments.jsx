import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Plus, Building2, Clock } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate, today } from '../../lib/utils';
import { PageHeader, PageLoader, StatusBadge, Table, Modal, Field } from '../../components/ui';

export default function PatientAppointments() {
  const { data, reload } = useFetch('/appointments');
  const [open, setOpen] = useState(false);
  if (!data) return <PageLoader />;
  const cancel = async (a) => {
    if (!confirm('Cancel this appointment?')) return;
    try {
      await api.patch(`/appointments/${a.id}`, { status: 'cancelled' });
      toast.success('Appointment cancelled');
      reload();
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <PageHeader title="Appointments" subtitle="Send a visit request to any hospital — they will confirm or reject it" icon={CalendarDays}
        actions={<button className="btn-primary" onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Book appointment</button>} />
      <div className="card">
        <Table
          rows={data}
          empty={{ title: 'No appointments', text: 'Book a consultation at any MedNexus hospital.', icon: CalendarDays }}
          columns={[
            {
              key: 'date', label: 'When', render: (a) => (
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <span className="text-[10px] font-bold uppercase">{new Date(a.date).toLocaleString('en', { month: 'short' })}</span>
                    <span className="text-lg leading-none font-extrabold">{a.date.slice(8)}</span>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 font-semibold text-slate-800"><Clock className="h-3.5 w-3.5 text-slate-400" /> {a.time}</p>
                    <p className="text-xs text-slate-500">{fmtDate(a.date)}</p>
                  </div>
                </div>
              ),
            },
            {
              key: 'hospital_name', label: 'Hospital', render: (a) => (
                <div>
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900"><Building2 className="h-4 w-4 text-slate-400" />{a.hospital_name}</p>
                  <p className="text-xs text-slate-500">{a.department || 'General'}{a.doctor_name ? ` · Dr. ${a.doctor_name}` : ' · Doctor to be assigned'}</p>
                </div>
              ),
            },
            { key: 'reason', label: 'Reason', render: (a) => a.reason },
            {
              key: 'status', label: 'Status', render: (a) => (
                <div>
                  <StatusBadge status={a.status} />
                  {a.status === 'requested' && <p className="mt-1 text-[11px] text-slate-500">Awaiting hospital confirmation</p>}
                </div>
              ),
            },
            {
              key: 'actions', label: '', className: 'text-right', render: (a) => (['requested', 'confirmed'].includes(a.status) && a.date >= today() ? (
                <button className="btn-ghost btn-sm text-rose-600" onClick={() => cancel(a)}>Cancel</button>
              ) : null),
            },
          ]}
        />
      </div>
      <BookModal open={open} onClose={() => setOpen(false)} onSaved={reload} />
    </div>
  );
}

function BookModal({ open, onClose, onSaved }) {
  const { data: hospitals } = useFetch('/public/hospitals');
  const [f, setF] = useState({ hospital_id: '', doctor_id: '', date: today(), time: '10:00', department: '', reason: '' });
  const { data: doctors } = useFetch(f.hospital_id ? `/public/hospitals/${f.hospital_id}/doctors` : null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, ...(k === 'hospital_id' ? { doctor_id: '' } : {}) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/appointments', { ...f, doctor_id: f.doctor_id || null });
      toast.success('Appointment requested — the hospital will confirm or reject shortly');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Book appointment">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Hospital">
          <select className="input" required value={f.hospital_id} onChange={set('hospital_id')}>
            <option value="">Select hospital…</option>
            {hospitals?.map((h) => <option key={h.id} value={h.id}>{h.name} — {h.city}</option>)}
          </select>
        </Field>
        <Field label="Doctor (optional)">
          <select className="input" value={f.doctor_id} onChange={set('doctor_id')} disabled={!f.hospital_id}>
            <option value="">Any available doctor</option>
            {f.hospital_id && doctors?.map((d) => <option key={d.id} value={d.id}>Dr. {d.name} — {d.specialization}{d.rating ? ` (★ ${d.rating})` : ''}</option>)}
          </select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date"><input type="date" className="input" min={today()} required value={f.date} onChange={set('date')} /></Field>
          <Field label="Time"><input type="time" className="input" required value={f.time} onChange={set('time')} /></Field>
          <Field label="Department"><input className="input" value={f.department} onChange={set('department')} placeholder="Cardiology" /></Field>
        </div>
        <Field label="Reason for visit"><textarea className="input min-h-20" required minLength={3} value={f.reason} onChange={set('reason')} /></Field>
        <p className="text-xs text-slate-500">The hospital reviews your request and confirms a doctor, or rejects it if the slot is unavailable. You will be notified of the decision.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
        </div>
      </form>
    </Modal>
  );
}
