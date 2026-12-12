import { Patient, User, Doctor, Hospital, Condition, Allergy, Medication, Immunization, Procedure, Lab, Encounter } from './db.js';
import { config } from './config.js';

// ---------- Knowledge base ----------
const ALLERGY_CLASSES = {
  penicillin: ['penicillin', 'amoxicillin', 'ampicillin', 'amoxiclav', 'augmentin', 'piperacillin', 'cloxacillin', 'flucloxacillin'],
  cephalosporin: ['cefixime', 'ceftriaxone', 'cefuroxime', 'cephalexin', 'cefpodoxime'],
  sulfa: ['sulfamethoxazole', 'cotrimoxazole', 'septran', 'bactrim', 'sulfasalazine'],
  nsaid: ['ibuprofen', 'aspirin', 'diclofenac', 'naproxen', 'ketorolac', 'aceclofenac', 'mefenamic'],
  aspirin: ['aspirin', 'ecosprin', 'disprin'],
  codeine: ['codeine', 'tramadol', 'morphine'],
  iodine: ['iodinated contrast', 'povidone'],
  latex: [],
  egg: ['influenza vaccine'],
  peanut: [],
  fluoroquinolone: ['ciprofloxacin', 'levofloxacin', 'ofloxacin', 'moxifloxacin'],
  macrolide: ['azithromycin', 'clarithromycin', 'erythromycin'],
};

const INTERACTIONS = [
  { a: ['warfarin', 'acenocoumarol'], b: ['aspirin', 'ibuprofen', 'diclofenac', 'naproxen', 'clopidogrel'], severity: 'high', note: 'Increased bleeding risk' },
  { a: ['clopidogrel'], b: ['omeprazole', 'esomeprazole'], severity: 'moderate', note: 'Reduced antiplatelet effect of clopidogrel' },
  { a: ['metformin'], b: ['iodinated contrast'], severity: 'high', note: 'Risk of lactic acidosis; hold metformin around contrast' },
  { a: ['enalapril', 'ramipril', 'lisinopril', 'telmisartan', 'losartan'], b: ['spironolactone', 'potassium chloride'], severity: 'high', note: 'Risk of hyperkalaemia' },
  { a: ['sildenafil', 'tadalafil'], b: ['nitroglycerin', 'isosorbide'], severity: 'high', note: 'Severe hypotension' },
  { a: ['simvastatin', 'atorvastatin'], b: ['clarithromycin', 'erythromycin', 'itraconazole'], severity: 'moderate', note: 'Increased statin levels, myopathy risk' },
  { a: ['ciprofloxacin', 'levofloxacin'], b: ['theophylline', 'tizanidine'], severity: 'moderate', note: 'Raised plasma levels of co-drug' },
  { a: ['sertraline', 'fluoxetine', 'escitalopram'], b: ['tramadol', 'linezolid', 'sumatriptan'], severity: 'high', note: 'Serotonin syndrome risk' },
  { a: ['digoxin'], b: ['amiodarone', 'verapamil'], severity: 'moderate', note: 'Digoxin toxicity risk' },
  { a: ['insulin', 'glimepiride', 'gliclazide'], b: ['propranolol', 'metoprolol'], severity: 'low', note: 'May mask hypoglycaemia symptoms' },
];

const HIGH_RISK_CONDITIONS = [
  { re: /diabet/i, weight: 2, label: 'Diabetes' },
  { re: /hypertens/i, weight: 2, label: 'Hypertension' },
  { re: /coronary|cardiac|heart|myocard|angina/i, weight: 3, label: 'Cardiac disease' },
  { re: /kidney|renal|ckd/i, weight: 3, label: 'Kidney disease' },
  { re: /asthma|copd/i, weight: 1, label: 'Respiratory disease' },
  { re: /cancer|carcinoma|tumou?r/i, weight: 3, label: 'Oncology history' },
  { re: /stroke/i, weight: 3, label: 'Stroke history' },
  { re: /thyroid/i, weight: 1, label: 'Thyroid disorder' },
];

// ---------- Context ----------
export async function buildContext(patientId) {
  const pid = Number(patientId);
  const p = await Patient.findOne({ id: pid }).lean();
  if (!p) return null;
  const u = await User.findOne({ id: p.user_id }).select('name email phone').lean();
  const [conditions, allergies, medications, immunizations, procedures, labs, encountersRaw] = await Promise.all([
    Condition.find({ patient_id: pid }).sort({ status: 1, onset_date: -1 }).lean(),
    Allergy.find({ patient_id: pid }).sort({ id: -1 }).lean(),
    Medication.find({ patient_id: pid }).sort({ status: 1, start_date: -1 }).lean(),
    Immunization.find({ patient_id: pid }).sort({ date: -1 }).lean(),
    Procedure.find({ patient_id: pid }).sort({ date: -1 }).lean(),
    Lab.find({ patient_id: pid }).sort({ date: -1, id: -1 }).lean(),
    Encounter.find({ patient_id: pid }).sort({ date: -1, id: -1 }).lean(),
  ]);
  const docIds = [...new Set(encountersRaw.map((e) => e.doctor_id).filter(Boolean))];
  const docs = await Doctor.find({ id: { $in: docIds } }).lean();
  const docUsers = await User.find({ id: { $in: docs.map((d) => d.user_id) } }).select('name').lean();
  const hospitals = await Hospital.find({ id: { $in: [...new Set(encountersRaw.map((e) => e.hospital_id).filter(Boolean))] } }).select('name').lean();
  const userMap = new Map(docUsers.map((x) => [x.id, x.name]));
  const docMap = new Map(docs.map((d) => [d.id, d]));
  const hospMap = new Map(hospitals.map((h) => [h.id, h.name]));
  const encounters = encountersRaw.map((e) => {
    const d = docMap.get(e.doctor_id);
    return { ...e, doctor_name: d ? userMap.get(d.user_id) : null, hospital_name: hospMap.get(e.hospital_id) ?? null, vitals: e.vitals || null };
  });
  return {
    patient: { ...p, name: u?.name ?? null, email: u?.email ?? null, phone: u?.phone ?? null },
    age: ageOf(p.dob),
    conditions, allergies, medications, immunizations, procedures, labs, encounters,
  };
}

function vitalsText(v) {
  return [
    v.bp_sys && v.bp_dia && `BP ${v.bp_sys}/${v.bp_dia} mmHg`,
    v.pulse && `pulse ${v.pulse} bpm`,
    v.spo2 && `SpO2 ${v.spo2}%`,
    v.temp && `temp ${v.temp}°F`,
    v.glucose && `glucose ${v.glucose} mg/dL`,
  ].filter(Boolean).join(', ') || 'not recorded';
}

export function ageOf(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
}

const norm = (s) => String(s || '').toLowerCase();

// ---------- Safety ----------
export function checkDrug(ctx, drugName) {
  const drug = norm(drugName);
  const alerts = [];
  if (!drug) return alerts;
  for (const al of ctx.allergies) {
    const sub = norm(al.substance);
    const cls = Object.entries(ALLERGY_CLASSES).find(([k]) => sub.includes(k));
    const members = cls ? [cls[0], ...cls[1]] : [sub];
    if (members.some((m) => m && (drug.includes(m) || m.includes(drug)))) {
      alerts.push({
        level: 'critical',
        type: 'allergy',
        message: `${drugName} conflicts with documented allergy to ${al.substance}${al.reaction ? ` (${al.reaction})` : ''}.`,
      });
    }
  }
  const active = ctx.medications.filter((m) => m.status === 'active');
  for (const m of active) {
    const other = norm(m.name);
    if (other === drug) {
      alerts.push({ level: 'warning', type: 'duplicate', message: `${m.name} is already an active medication (therapeutic duplication).` });
      continue;
    }
    for (const rule of INTERACTIONS) {
      const hit =
        (rule.a.some((x) => drug.includes(x)) && rule.b.some((x) => other.includes(x))) ||
        (rule.b.some((x) => drug.includes(x)) && rule.a.some((x) => other.includes(x)));
      if (hit) {
        alerts.push({
          level: rule.severity === 'high' ? 'critical' : 'warning',
          type: 'interaction',
          message: `${drugName} + ${m.name}: ${rule.note}.`,
        });
      }
    }
  }
  const ckd = ctx.conditions.some((c) => c.status === 'active' && /kidney|renal|ckd/i.test(c.name));
  if (ckd && /metformin|ibuprofen|diclofenac|naproxen|gentamicin/.test(drug)) {
    alerts.push({ level: 'warning', type: 'condition', message: `${drugName} requires caution / dose adjustment in kidney disease.` });
  }
  const preg = ctx.conditions.some((c) => c.status === 'active' && /pregnan/i.test(c.name));
  if (preg && /warfarin|isotretinoin|enalapril|ramipril|losartan|telmisartan|atorvastatin|valproate/.test(drug)) {
    alerts.push({ level: 'critical', type: 'condition', message: `${drugName} is contraindicated in pregnancy.` });
  }
  return alerts;
}

function crossAlerts(ctx) {
  const alerts = [];
  const active = ctx.medications.filter((m) => m.status === 'active');
  const seen = new Set();
  for (const m of active) {
    const subCtx = { ...ctx, medications: active.filter((x) => x.id !== m.id) };
    for (const a of checkDrug(subCtx, m.name)) {
      if (a.type === 'duplicate') continue;
      const key = a.message.split(':')[1] || a.message;
      if (!seen.has(key)) {
        seen.add(key);
        alerts.push(a);
      }
    }
  }
  return alerts;
}

// ---------- Vitals / labs ----------
function latestVitals(ctx) {
  const withV = ctx.encounters.filter((e) => e.vitals);
  return { latest: withV[0]?.vitals || null, date: withV[0]?.date || null, series: withV.slice(0, 10).reverse() };
}

function abnormalLabs(ctx) {
  const latestByTest = new Map();
  for (const l of ctx.labs) if (!latestByTest.has(l.test_name)) latestByTest.set(l.test_name, l);
  return [...latestByTest.values()].filter((l) => l.flag && l.flag !== 'normal');
}

// ---------- Repeated-test detection ----------
const TEST_ALIASES = [
  [/^(hba1c|glycated h(a)?emoglobin|glycosylated h(a)?emoglobin)$/i, 'HbA1c'],
  [/^(cbc|complete blood count|haemogram|hemogram)$/i, 'Complete Blood Count (CBC)'],
  [/^(lipid profile|lipid panel)$/i, 'Lipid Profile'],
  [/^(lft|liver function tests?)$/i, 'Liver Function Test'],
  [/^(kft|rft|kidney function tests?|renal function tests?)$/i, 'Kidney Function Test'],
  [/^(tft|thyroid profile)$/i, 'Thyroid Profile'],
  [/^(usg abdomen.*|ultrasound abdomen.*)$/i, 'Ultrasound Abdomen'],
  [/^(chest x-?ray|x-?ray chest)$/i, 'Chest X-Ray'],
];
const baseTestName = (raw) => {
  const t = String(raw || '').trim().replace(/\s+/g, ' ');
  const hit = TEST_ALIASES.find(([re]) => re.test(t));
  return hit ? hit[1] : t;
};
const testKey = (raw) => norm(baseTestName(raw)).replace(/[^a-z0-9]/g, '');

export function detectRepeatedTests(ctx, windowDays = 90) {
  const cutoff = Date.now() - windowDays * 864e5;
  const groups = new Map();
  for (const l of ctx?.labs || []) {
    const ts = l.date ? new Date(l.date).getTime() : NaN;
    if (!Number.isFinite(ts) || ts < cutoff) continue;
    const key = testKey(l.test_name);
    if (!key) continue;
    const g = groups.get(key) || { test_name: baseTestName(l.test_name), count: 0, dates: [], results: [] };
    g.count += 1;
    g.dates.push(l.date);
    g.results.push({ date: l.date, value: l.value ?? l.value_text, unit: l.unit || '', flag: l.flag || 'normal' });
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.count >= 2)
    .map((g) => {
      g.dates.sort();
      g.results.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return {
        test_name: g.test_name,
        count: g.count,
        window_days: windowDays,
        first_date: g.dates[0],
        last_date: g.dates[g.dates.length - 1],
        results: g.results.slice(0, 4),
      };
    })
    .sort((a, b) => b.count - a.count || String(b.last_date).localeCompare(String(a.last_date)));
}

export function riskAssessment(ctx) {
  const factors = [];
  let score = 0;
  const add = (w, f) => {
    score += w;
    factors.push(f);
  };
  if (ctx.age >= 65) add(2, `Age ${ctx.age}`);
  else if (ctx.age >= 45) add(1, `Age ${ctx.age}`);
  const activeConds = ctx.conditions.filter((c) => c.status === 'active');
  for (const rule of HIGH_RISK_CONDITIONS) {
    if (activeConds.some((c) => rule.re.test(c.name))) add(rule.weight, rule.label);
  }
  const { latest } = latestVitals(ctx);
  if (latest) {
    if (latest.bp_sys >= 160 || latest.bp_dia >= 100) add(3, `Stage 2 BP ${latest.bp_sys}/${latest.bp_dia}`);
    else if (latest.bp_sys >= 140 || latest.bp_dia >= 90) add(2, `Elevated BP ${latest.bp_sys}/${latest.bp_dia}`);
    if (latest.spo2 && latest.spo2 < 94) add(2, `Low SpO2 ${latest.spo2}%`);
    if (latest.glucose >= 200) add(2, `High glucose ${latest.glucose} mg/dL`);
  }
  const p = ctx.patient;
  const bmi = p.height_cm && p.weight_kg ? +(p.weight_kg / (p.height_cm / 100) ** 2).toFixed(1) : null;
  if (bmi >= 30) add(1, `Obesity (BMI ${bmi})`);
  const activeMeds = ctx.medications.filter((m) => m.status === 'active').length;
  if (activeMeds >= 5) add(1, `Polypharmacy (${activeMeds} active meds)`);
  if (ctx.allergies.some((a) => a.severity === 'severe')) add(1, 'Severe allergy on record');
  const ab = abnormalLabs(ctx);
  if (ab.some((l) => l.flag === 'critical')) add(2, 'Critical lab value');
  else if (ab.length) add(1, `${ab.length} abnormal lab result(s)`);
  const level = score >= 7 ? 'High' : score >= 3 ? 'Moderate' : 'Low';
  return { score, level, factors, bmi };
}

// ---------- Summary ----------
export function localSummary(ctx) {
  const p = ctx.patient;
  const activeConds = ctx.conditions.filter((c) => c.status === 'active');
  const chronic = activeConds.filter((c) => c.chronic);
  const meds = ctx.medications.filter((m) => m.status === 'active');
  const { latest, date: vitalsDate } = latestVitals(ctx);
  const ab = abnormalLabs(ctx);
  const repeats = detectRepeatedTests(ctx);
  const risk = riskAssessment(ctx);
  const alerts = [
    ...ctx.allergies
      .filter((a) => a.severity === 'severe')
      .map((a) => ({ level: 'critical', type: 'allergy', message: `Severe allergy: ${a.substance}${a.reaction ? ` → ${a.reaction}` : ''}` })),
    ...crossAlerts(ctx),
    ...ab.filter((l) => l.flag === 'critical').map((l) => ({ level: 'critical', type: 'lab', message: `Critical ${l.test_name}: ${l.value ?? l.value_text} ${l.unit || ''} (${l.date})` })),
  ];

  const lastEnc = ctx.encounters[0];
  const sentences = [];
  sentences.push(
    `${p.name} is a ${ctx.age ?? '?'}-year-old ${norm(p.gender) || 'patient'}${p.blood_group ? ` (blood group ${p.blood_group})` : ''}` +
      (chronic.length ? ` with chronic ${list(chronic.map((c) => c.name))}.` : activeConds.length ? ` with active ${list(activeConds.map((c) => c.name))}.` : ' with no active chronic conditions on record.')
  );
  sentences.push(
    ctx.allergies.length
      ? `Documented allergies: ${list(ctx.allergies.map((a) => `${a.substance}${a.severity ? ` (${a.severity})` : ''}`))}.`
      : 'No known drug allergies (NKDA).'
  );
  if (meds.length) sentences.push(`Currently on ${meds.length} medication(s): ${list(meds.map((m) => `${m.name} ${m.dosage || ''}`.trim()))}.`);
  if (lastEnc)
    sentences.push(
      `Most recent visit on ${lastEnc.date} (${lastEnc.type}) at ${lastEnc.hospital_name || 'a network hospital'}` +
        `${lastEnc.diagnosis ? ` — diagnosed with ${lastEnc.diagnosis}` : ''}${lastEnc.chief_complaint ? `, presenting with ${lastEnc.chief_complaint.toLowerCase()}` : ''}.`
    );
  if (latest) sentences.push(`Latest vitals (${vitalsDate}): ${vitalsText(latest)}.`);
  if (ab.length) sentences.push(`Abnormal labs: ${list(ab.map((l) => `${l.test_name} ${l.value ?? l.value_text}${l.unit ? ' ' + l.unit : ''} (${l.flag})`))}.`);
  if (repeats.length)
    sentences.push(
      `Repeated testing within the last ${repeats[0].window_days} days: ${list(repeats.map((r) => `${r.test_name} ×${r.count} (last ${r.last_date})`))}.`
    );
  const surg = ctx.procedures.slice(0, 3);
  if (surg.length) sentences.push(`Past procedures: ${list(surg.map((s) => `${s.name}${s.date ? ` (${s.date.slice(0, 4)})` : ''}`))}.`);
  sentences.push(`Overall clinical risk is assessed as ${risk.level.toUpperCase()} (score ${risk.score}).`);

  const hospitals = [...new Set(ctx.encounters.map((e) => e.hospital_name).filter(Boolean))];
  return {
    headline: `${risk.level} risk · ${activeConds.length} active condition(s) · ${meds.length} active med(s) · ${ctx.allergies.length} allergy(ies)`,
    narrative: sentences.join(' '),
    keyPoints: [
      ...(chronic.length ? [`Chronic: ${chronic.map((c) => c.name).join(', ')}`] : []),
      ...(ctx.allergies.length ? [`Allergies: ${ctx.allergies.map((a) => a.substance).join(', ')}`] : ['NKDA']),
      ...(meds.length ? [`Active meds: ${meds.map((m) => m.name).join(', ')}`] : []),
      `Visits: ${ctx.encounters.length} across ${hospitals.length} hospital(s)`,
      ...(repeats.length ? [`Repeated tests: ${repeats.map((r) => `${r.test_name} ×${r.count}`).join(', ')} in ${repeats[0].window_days} days`] : []),
      ...(ctx.immunizations.length ? [`Last vaccine: ${ctx.immunizations[0].vaccine} (${ctx.immunizations[0].date || 'n/a'})`] : []),
    ],
    alerts,
    risk,
    vitals: latest ? { ...latest, date: vitalsDate } : null,
    abnormalLabs: ab,
    repeatedLabs: repeats,
    hospitals,
    recommendations: recommendations(ctx, risk, latest, ab),
  };
}

function recommendations(ctx, risk, latest, ab) {
  const recs = [];
  const names = ctx.conditions.filter((c) => c.status === 'active').map((c) => norm(c.name)).join(' ');
  const recentLab = (re) => ctx.labs.find((l) => re.test(l.test_name));
  if (/diabet/.test(names)) {
    const a1c = recentLab(/hba1c/i);
    if (!a1c || monthsAgo(a1c.date) > 3) recs.push('HbA1c is due (last result older than 3 months or missing).');
    recs.push('Annual diabetic eye and foot examination.');
  }
  if (/hypertens/.test(names) && latest && (latest.bp_sys >= 140 || latest.bp_dia >= 90)) recs.push('BP above target — review antihypertensive regimen and adherence.');
  if (/kidney|ckd|renal/.test(names)) recs.push('Monitor serum creatinine / eGFR and adjust renally-cleared drugs.');
  if (ab.length) recs.push(`Repeat/trend abnormal labs: ${ab.map((l) => l.test_name).join(', ')}.`);
  for (const rep of detectRepeatedTests(ctx))
    recs.push(`${rep.test_name} was done ${rep.count} times within ${rep.window_days} days (last ${rep.last_date}) — review the existing result before ordering it again.`);
  if (ctx.age >= 60 && !ctx.immunizations.some((i) => /influenza|flu/i.test(i.vaccine) && monthsAgo(i.date) < 12)) recs.push('Annual influenza vaccination recommended (age ≥ 60).');
  if (risk.bmi >= 30) recs.push('Lifestyle and weight-management counselling.');
  if (!recs.length) recs.push('Continue routine preventive care.');
  return recs;
}

const monthsAgo = (d) => (d ? (Date.now() - new Date(d).getTime()) / (30 * 864e5) : Infinity);
function list(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

// ---------- LLM (optional) ----------
export const llmEnabled = () => Boolean(config.llm.apiKey);

async function callLLM(messages, maxTokens = 600) {
  const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.llm.apiKey}` },
    body: JSON.stringify({ model: config.llm.model, messages, temperature: 0.2, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}`);
  const j = await res.json();
  return j.choices?.[0]?.message?.content?.trim();
}

function compactRecord(ctx) {
  return JSON.stringify({
    patient: { age: ctx.age, gender: ctx.patient.gender, blood_group: ctx.patient.blood_group },
    conditions: ctx.conditions.map((c) => ({ name: c.name, status: c.status, chronic: !!c.chronic, onset: c.onset_date })),
    allergies: ctx.allergies.map((a) => ({ substance: a.substance, reaction: a.reaction, severity: a.severity })),
    medications: ctx.medications.map((m) => ({ name: m.name, dosage: m.dosage, frequency: m.frequency, status: m.status })),
    encounters: ctx.encounters.slice(0, 8).map((e) => ({ date: e.date, type: e.type, hospital: e.hospital_name, complaint: e.chief_complaint, diagnosis: e.diagnosis, vitals: e.vitals, notes: e.notes })),
    labs: ctx.labs.slice(0, 20).map((l) => ({ test: l.test_name, value: l.value ?? l.value_text, unit: l.unit, flag: l.flag, date: l.date })),
    repeated_tests: detectRepeatedTests(ctx).map((r) => ({ test: r.test_name, count: r.count, window_days: r.window_days, last_date: r.last_date })),
    procedures: ctx.procedures.map((p) => ({ name: p.name, date: p.date })),
    immunizations: ctx.immunizations.map((i) => ({ vaccine: i.vaccine, date: i.date })),
  });
}

export async function summarize(ctx) {
  const base = localSummary(ctx);
  base.engine = 'MedNexus Clinical Engine';
  if (!llmEnabled()) return base;
  try {
    const text = await callLLM([
      { role: 'system', content: 'You are a clinical documentation assistant. Write a concise (120-180 words) clinical history summary for a treating doctor using ONLY the supplied record. No invented facts. Highlight allergies, chronic conditions, active medications, recent visits and abnormal results. Plain prose, no markdown headings.' },
      { role: 'user', content: compactRecord(ctx) },
    ]);
    if (text) {
      base.narrative = text;
      base.engine = `LLM · ${config.llm.model}`;
    }
  } catch {
    base.engine = 'MedNexus Clinical Engine (LLM unavailable)';
  }
  return base;
}

// ---------- Chat ----------
const DISCLAIMER = 'This is decision support, not a diagnosis. Please consult a qualified doctor.';

export async function chat({ ctx, message, history = [], role }) {
  if (llmEnabled()) {
    try {
      const sys =
        role === 'doctor'
          ? 'You are MedNexus Copilot, assisting a licensed doctor. Answer questions about the patient strictly from the supplied record; say when information is missing. Be concise and clinical.'
          : 'You are MedNexus Health Assistant for a patient. Explain their own records in simple language, give general wellness guidance, never prescribe or diagnose, and advise seeing a doctor for concerns. For emergencies tell them to call 108/112 immediately.';
      const reply = await callLLM([
        { role: 'system', content: `${sys}\nPatient record JSON: ${ctx ? compactRecord(ctx) : 'none'}` },
        ...history.slice(-8).map((h) => ({ role: h.role === 'user' ? 'user' : 'assistant', content: String(h.content).slice(0, 2000) })),
        { role: 'user', content: message },
      ]);
      if (reply) return { reply, engine: 'llm' };
    } catch {
      /* fall through to rule-based engine */
    }
  }
  return { reply: ruleChat(ctx, message, role), engine: 'local' };
}

function ruleChat(ctx, message, role) {
  const m = norm(message);
  if (/chest pain|can'?t breathe|unconscious|stroke|severe bleeding|suicid/.test(m))
    return 'EMERGENCY: This may be an emergency. Call 108 / 112 immediately or go to the nearest emergency department. If you are in a hospital, alert staff now.';
  if (!ctx) return `I can help you navigate MedNexus — your health card, consents, records and appointments. ${DISCLAIMER}`;
  const s = localSummary(ctx);
  const meds = ctx.medications.filter((x) => x.status === 'active');
  if (/summar|overview|history|brief/.test(m)) return s.narrative;
  if (/allerg/.test(m))
    return ctx.allergies.length ? `Allergies on record:\n${ctx.allergies.map((a) => `• ${a.substance} — ${a.reaction || 'reaction n/a'} (${a.severity})`).join('\n')}` : 'No known drug allergies are recorded.';
  if (/medic|drug|tablet|prescri|taking/.test(m)) {
    const drugQ = message.match(/(?:give|prescribe|start|add|take)\s+([a-z][a-z0-9-]+)/i);
    if (drugQ) {
      const al = checkDrug(ctx, drugQ[1]);
      return al.length ? `Safety check for ${drugQ[1]}:\n${al.map((a) => `• [${a.level}] ${a.message}`).join('\n')}` : `No allergy or interaction conflicts found for ${drugQ[1]} against the current record.`;
    }
    return meds.length ? `Active medications:\n${meds.map((x) => `• ${x.name} ${x.dosage || ''} — ${x.frequency || ''}${x.instructions ? ` (${x.instructions})` : ''}`).join('\n')}` : 'No active medications.';
  }
  if (/condition|disease|diagnos|problem/.test(m)) {
    const c = ctx.conditions.filter((x) => x.status === 'active');
    return c.length ? `Active conditions:\n${c.map((x) => `• ${x.name}${x.icd_code ? ` [${x.icd_code}]` : ''}${x.chronic ? ' — chronic' : ''}`).join('\n')}` : 'No active conditions recorded.';
  }
  if (/bp|blood pressure|vital|pulse|sugar|glucose|spo2|oxygen/.test(m)) {
    const v = s.vitals;
    if (!v) return 'No vitals recorded yet.';
    let txt = `Latest vitals (${v.date}): ${vitalsText(v)}.`;
    if (role === 'patient') {
      if (v.bp_sys >= 140 || v.bp_dia >= 90) txt += '\nYour BP is above the normal range (<130/80). Reduce salt, stay active, take medicines regularly and follow up with your doctor.';
      if (v.glucose >= 180) txt += '\nYour sugar reading is high. Follow your diet plan and discuss with your doctor.';
    }
    return txt;
  }
  if (/lab|test|report|result/.test(m)) {
    const recent = ctx.labs.slice(0, 8);
    const note = s.repeatedLabs.length
      ? `\n\nPossible repeat testing: ${s.repeatedLabs.map((r) => `${r.test_name} ×${r.count} in ${r.window_days} days`).join(', ')}. Consider using the existing result before repeating.`
      : '';
    return recent.length ? `Recent lab results:\n${recent.map((l) => `• ${l.test_name}: ${l.value ?? l.value_text} ${l.unit || ''} (${l.flag}) — ${l.date}`).join('\n')}${note}` : 'No lab results recorded.';
  }
  if (/last visit|recent visit|encounter|when.*visit/.test(m)) {
    const e = ctx.encounters[0];
    return e ? `Last visit: ${e.date} — ${e.type} at ${e.hospital_name} with Dr. ${e.doctor_name}. Complaint: ${e.chief_complaint || 'n/a'}. Diagnosis: ${e.diagnosis || 'n/a'}.` : 'No visits recorded.';
  }
  if (/risk/.test(m)) return `Risk level: ${s.risk.level} (score ${s.risk.score}). Factors: ${s.risk.factors.join(', ') || 'none'}.`;
  if (/vaccin|immuni/.test(m))
    return ctx.immunizations.length ? ctx.immunizations.map((i) => `• ${i.vaccine} ${i.dose || ''} — ${i.date}`).join('\n') : 'No immunizations recorded.';
  if (/recommend|advice|suggest|next step|what should/.test(m)) return `Suggestions:\n${s.recommendations.map((r) => `• ${r}`).join('\n')}\n\n${DISCLAIMER}`;
  if (/diet|exercise|lifestyle|healthy/.test(m))
    return `General guidance: balanced diet rich in vegetables & whole grains, limit salt/sugar, 150 min/week moderate exercise, 7-8 h sleep, avoid tobacco & alcohol. ${DISCLAIMER}`;
  return `I can answer about: summary, allergies, medications, conditions, vitals/BP, labs, last visit, vaccines, risk and recommendations.${role === 'doctor' ? ' Try "can I prescribe amoxicillin?"' : ''}`;
}
