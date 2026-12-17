import { useState } from 'react';
import toast from 'react-hot-toast';
import { api } from '../lib/api';
import { Modal, Field } from './ui';
import { today } from '../lib/utils';

export const ITEM_FIELDS = {
  conditions: {
    label: 'Condition',
    fields: [
      { name: 'name', label: 'Condition / diagnosis', required: true, placeholder: 'e.g. Type 2 Diabetes Mellitus' },
      { name: 'icd_code', label: 'ICD-10 code', placeholder: 'E11.9', clinician: true },
      { name: 'status', label: 'Status', type: 'select', options: ['active', 'resolved'] },
      { name: 'onset_date', label: 'Onset date', type: 'date' },
      { name: 'chronic', label: 'Chronic condition', type: 'checkbox' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
  },
  allergies: {
    label: 'Allergy',
    fields: [
      { name: 'substance', label: 'Substance', required: true, placeholder: 'e.g. Penicillin' },
      { name: 'severity', label: 'Severity', type: 'select', options: ['mild', 'moderate', 'severe'] },
      { name: 'reaction', label: 'Reaction', placeholder: 'e.g. Rash, anaphylaxis', full: true },
    ],
  },
  medications: {
    label: 'Medication',
    fields: [
      { name: 'name', label: 'Medicine', required: true, placeholder: 'e.g. Metformin' },
      { name: 'dosage', label: 'Dosage', placeholder: '500 mg' },
      { name: 'frequency', label: 'Frequency', placeholder: 'Twice daily' },
      { name: 'duration', label: 'Duration', placeholder: '30 days' },
      { name: 'route', label: 'Route', type: 'select', options: ['Oral', 'IV', 'IM', 'SC', 'Topical', 'Inhalation', 'Other'] },
      { name: 'start_date', label: 'Start date', type: 'date' },
      { name: 'instructions', label: 'Instructions', full: true, placeholder: 'After meals' },
    ],
  },
  immunizations: {
    label: 'Immunization',
    fields: [
      { name: 'vaccine', label: 'Vaccine', required: true },
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'dose', label: 'Dose', placeholder: '1 / Booster' },
      { name: 'notes', label: 'Notes' },
    ],
  },
  procedures: {
    label: 'Procedure / surgery',
    fields: [
      { name: 'name', label: 'Procedure', required: true },
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
  },
  labs: {
    label: 'Lab result',
    fields: [
      { name: 'test_name', label: 'Test', required: true, placeholder: 'HbA1c' },
      { name: 'value', label: 'Value', type: 'number' },
      { name: 'unit', label: 'Unit', placeholder: '%' },
      { name: 'date', label: 'Date', type: 'date' },
      { name: 'ref_low', label: 'Ref. low', type: 'number' },
      { name: 'ref_high', label: 'Ref. high', type: 'number' },
      { name: 'flag', label: 'Flag (auto if blank)', type: 'select', options: ['', 'normal', 'low', 'high', 'critical'] },
    ],
  },
};

export function FormFields({ fields, value, onChange, isClinician = true }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.filter((f) => isClinician || !f.clinician).map((f) => {
        const v = value[f.name] ?? '';
        const set = (x) => onChange({ ...value, [f.name]: x });
        return (
          <Field key={f.name} label={f.type === 'checkbox' ? null : f.label} className={f.full || f.type === 'textarea' ? 'sm:col-span-2' : ''}>
            {f.type === 'select' ? (
              <select className="input" value={v} onChange={(e) => set(e.target.value)}>
                {f.options.map((o) => <option key={o} value={o}>{o || '—'}</option>)}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea className="input min-h-20" value={v} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />
            ) : f.type === 'checkbox' ? (
              <span className="mt-6 flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-sky-600" checked={!!value[f.name]} onChange={(e) => set(e.target.checked)} /> {f.label}
              </span>
            ) : (
              <input className="input" type={f.type || 'text'} step="any" value={v} required={f.required} onChange={(e) => set(e.target.value)} placeholder={f.placeholder} />
            )}
          </Field>
        );
      })}
    </div>
  );
}

export function AddItemModal({ open, onClose, type, patientId, onSaved, isClinician, editing }) {
  const cfg = ITEM_FIELDS[type];
  const defaults = { status: 'active', severity: 'moderate', route: 'Oral', date: today(), start_date: today() };
  const [value, setValue] = useState(() => {
    if (!editing || !cfg) return defaults;
    const init = { ...defaults };
    for (const f of cfg.fields) if (editing[f.name] != null) init[f.name] = editing[f.name];
    return init;
  });
  const [busy, setBusy] = useState(false);
  if (!cfg) return null;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(value).filter(([k]) => cfg.fields.some((f) => f.name === k)));
      if (body.flag === '') delete body.flag;
      if (editing) {
        await api.patch(`/patients/${patientId}/items/${type}/${editing.id}`, body);
        toast.success(`${cfg.label} updated`);
      } else {
        await api.post(`/patients/${patientId}/items/${type}`, body);
        toast.success(`${cfg.label} added${isClinician ? '' : ' — pending doctor verification'}`);
      }
      setValue(defaults);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title={editing ? `Edit ${cfg.label.toLowerCase()}` : `Add ${cfg.label.toLowerCase()}`}>
      <form onSubmit={submit} className="space-y-5">
        {!isClinician && <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Self-reported entries are marked <b>unverified</b> until a treating doctor confirms them.</p>}
        <FormFields fields={cfg.fields} value={value} onChange={setValue} isClinician={isClinician} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
