import { buildContext } from './ai.js';

const SYS = 'https://mednexus.health/fhir';

// Builds a FHIR R4 "collection" Bundle so records can be exchanged with any HL7 FHIR-compliant system.
export async function patientBundle(patientId) {
  const ctx = await buildContext(patientId);
  const p = ctx.patient;
  const pref = `Patient/${p.health_id}`;
  const entries = [];
  const add = (resource) => entries.push({ fullUrl: `urn:uuid:${resource.resourceType}-${resource.id}`, resource });
  const [given, ...rest] = p.name.split(' ');

  add({
    resourceType: 'Patient',
    id: p.health_id,
    identifier: [{ system: `${SYS}/health-id`, value: p.health_id }],
    name: [{ text: p.name, given: [given], family: rest.join(' ') || undefined }],
    gender: ({ male: 'male', female: 'female' })[String(p.gender).toLowerCase()] || 'other',
    birthDate: p.dob,
    telecom: [p.phone && { system: 'phone', value: p.phone }, p.email && { system: 'email', value: p.email }].filter(Boolean),
    address: [{ text: p.address, city: p.city, state: p.state, country: 'IN' }],
    contact: p.emergency_name
      ? [{ relationship: [{ text: p.emergency_relation }], name: { text: p.emergency_name }, telecom: [{ system: 'phone', value: p.emergency_phone }] }]
      : undefined,
    extension: p.blood_group ? [{ url: `${SYS}/StructureDefinition/blood-group`, valueString: p.blood_group }] : undefined,
  });

  for (const c of ctx.conditions)
    add({
      resourceType: 'Condition',
      id: `c${c.id}`,
      subject: { reference: pref },
      clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: c.status === 'active' ? 'active' : 'resolved' }] },
      code: { text: c.name, coding: c.icd_code ? [{ system: 'http://hl7.org/fhir/sid/icd-10', code: c.icd_code, display: c.name }] : undefined },
      onsetDateTime: c.onset_date || undefined,
      category: c.chronic ? [{ text: 'chronic' }] : undefined,
    });

  for (const a of ctx.allergies)
    add({
      resourceType: 'AllergyIntolerance',
      id: `a${a.id}`,
      patient: { reference: pref },
      code: { text: a.substance },
      criticality: a.severity === 'severe' ? 'high' : 'low',
      reaction: a.reaction ? [{ manifestation: [{ text: a.reaction }], severity: a.severity === 'severe' ? 'severe' : a.severity === 'mild' ? 'mild' : 'moderate' }] : undefined,
    });

  for (const m of ctx.medications)
    add({
      resourceType: 'MedicationStatement',
      id: `m${m.id}`,
      subject: { reference: pref },
      status: m.status === 'active' ? 'active' : m.status === 'stopped' ? 'stopped' : 'completed',
      medicationCodeableConcept: { text: m.name },
      effectivePeriod: { start: m.start_date || undefined, end: m.end_date || undefined },
      dosage: [{ text: [m.dosage, m.frequency, m.duration, m.instructions].filter(Boolean).join(' · '), route: { text: m.route } }],
    });

  for (const i of ctx.immunizations)
    add({ resourceType: 'Immunization', id: `i${i.id}`, patient: { reference: pref }, status: 'completed', vaccineCode: { text: i.vaccine }, occurrenceDateTime: i.date, protocolApplied: i.dose ? [{ doseNumberString: i.dose }] : undefined });

  for (const pr of ctx.procedures)
    add({ resourceType: 'Procedure', id: `p${pr.id}`, subject: { reference: pref }, status: 'completed', code: { text: pr.name }, performedDateTime: pr.date, note: pr.notes ? [{ text: pr.notes }] : undefined });

  for (const l of ctx.labs)
    add({
      resourceType: 'Observation',
      id: `l${l.id}`,
      status: 'final',
      category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
      subject: { reference: pref },
      code: { text: l.test_name },
      effectiveDateTime: l.date,
      valueQuantity: l.value != null ? { value: l.value, unit: l.unit } : undefined,
      valueString: l.value == null ? l.value_text : undefined,
      referenceRange: l.ref_low != null || l.ref_high != null ? [{ low: { value: l.ref_low }, high: { value: l.ref_high } }] : undefined,
      interpretation: [{ text: l.flag }],
    });

  for (const e of ctx.encounters) {
    add({
      resourceType: 'Encounter',
      id: `e${e.id}`,
      status: 'finished',
      class: { code: e.type === 'IPD' ? 'IMP' : e.type === 'Emergency' ? 'EMER' : 'AMB', display: e.type },
      subject: { reference: pref },
      period: { start: e.date },
      reasonCode: e.chief_complaint ? [{ text: e.chief_complaint }] : undefined,
      diagnosis: e.diagnosis ? [{ condition: { display: e.diagnosis } }] : undefined,
      serviceProvider: { display: e.hospital_name },
      participant: e.doctor_name ? [{ individual: { display: `Dr. ${e.doctor_name}` } }] : undefined,
    });
    const v = e.vitals;
    if (v?.bp_sys)
      add({
        resourceType: 'Observation',
        id: `bp${e.id}`,
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
        code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }] },
        subject: { reference: pref },
        effectiveDateTime: e.date,
        component: [
          { code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic' }] }, valueQuantity: { value: v.bp_sys, unit: 'mmHg' } },
          { code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic' }] }, valueQuantity: { value: v.bp_dia, unit: 'mmHg' } },
        ],
      });
  }

  return {
    resourceType: 'Bundle',
    id: `mednexus-${p.health_id}-${Date.now()}`,
    meta: { lastUpdated: new Date().toISOString(), profile: ['http://hl7.org/fhir/R4/bundle.html'] },
    type: 'collection',
    timestamp: new Date().toISOString(),
    total: entries.length,
    entry: entries.map((e) => JSON.parse(JSON.stringify(e))),
  };
}
