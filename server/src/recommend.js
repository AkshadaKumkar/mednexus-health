import { Doctor, User, Hospital, Review } from './db.js';

const SPECIALTIES = [
  { name: 'Cardiology', re: /heart|cardiac|cardio|chest pain|palpitation|angina|blood pressure|hypertens|cholesterol|lipid|coronary|arrhythm|atrial/i },
  { name: 'Endocrinology', re: /diabet|sugar|hba1c|thyroid|hormone|obesity|metabolic|pcos/i },
  { name: 'Nephrology', re: /kidney|renal|creatinine|dialysis|nephro/i },
  { name: 'Pulmonology', re: /asthma|copd|breath|lung|cough|pneumon|tubercul|wheez|respirat/i },
  { name: 'Gastroenterology', re: /stomach|abdomen|liver|gastro|acidity|reflux|ulcer|constipat|diarrh|jaundice/i },
  { name: 'Neurology', re: /headache|migraine|seizure|stroke|nerve|neuro|memory|dizz|epilep|paralys/i },
  { name: 'Orthopaedics', re: /bone|joint|knee|back pain|spine|fracture|arthrit|shoulder|ortho/i },
  { name: 'Dermatology', re: /skin|rash|acne|itch|eczema|psoria|hair loss|derma/i },
  { name: 'Ophthalmology', re: /eye|vision|sight|cataract|glaucoma|ophthal/i },
  { name: 'ENT', re: /ear|nose|throat|sinus|hearing|tonsil|vertigo/i },
  { name: 'Gynaecology', re: /pregnan|menstru|period|uterus|ovary|gynae|gyneco/i },
  { name: 'Urology', re: /urine|urinary|prostate|kidney stone|bladder|urolog/i },
  { name: 'Psychiatry', re: /anxiety|depress|sleep|mental|stress|panic|psychiatr/i },
  { name: 'Oncology', re: /cancer|tumou?r|carcinoma|chemotherapy|oncol/i },
  { name: 'Paediatrics', re: /child|infant|baby|paediatr|pediatr/i },
];

const GENERAL = 'General Medicine';
const norm = (s) => String(s || '').toLowerCase();

export function matchSpecializations(text) {
  const t = String(text || '');
  return SPECIALTIES.filter((sp) => sp.re.test(t)).map((sp) => sp.name);
}

export async function ratingsFor(doctorIds) {
  const ids = [...new Set((doctorIds || []).filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await Review.aggregate([
    { $match: { doctor_id: { $in: ids }, verified: true } },
    { $group: { _id: '$doctor_id', rating: { $avg: '$rating' }, review_count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [r._id, { rating: +r.rating.toFixed(1), review_count: r.review_count }]));
}

export async function recommendDoctors({ text = '', conditions = [], limit = 8 }) {
  const fromText = matchSpecializations(text);
  const fromConditions = matchSpecializations(conditions.map((c) => c.name || c).join(' '));
  const weight = new Map();
  const reasons = new Map();
  const bump = (spec, w, reason) => {
    weight.set(spec, (weight.get(spec) || 0) + w);
    if (reason) {
      const r = reasons.get(spec) || [];
      if (!r.includes(reason)) r.push(reason);
      reasons.set(spec, r);
    }
  };
  fromText.forEach((s) => bump(s, 10, `Matches your symptoms: "${text.trim().slice(0, 80)}"`));
  fromConditions.forEach((s) => bump(s, 5, 'Matches an active condition on your record'));
  bump(GENERAL, 1, 'First-contact physician for general concerns');

  const specializations = [...weight.entries()].sort((a, b) => b[1] - a[1]).map(([spec]) => spec);
  const specRank = new Map(specializations.map((s, i) => [s, i]));

  const doctors = await Doctor.find({ specialization: { $in: specializations } }).lean();
  if (!doctors.length) return { query: text.trim(), specializations: specializations.map((s) => ({ specialization: s, reasons: reasons.get(s) || [] })), doctors: [] };

  const [users, hospitals, ratings] = await Promise.all([
    User.find({ id: { $in: doctors.map((d) => d.user_id) }, status: 'active' }).select('id name').lean(),
    Hospital.find({ status: 'approved' }).select('id name city').lean(),
    ratingsFor(doctors.map((d) => d.id)),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u.name]));
  const hospMap = new Map(hospitals.map((h) => [h.id, h]));

  const list = doctors
    .filter((d) => userMap.has(d.user_id) && hospMap.has(d.hospital_id))
    .map((d) => {
      const r = ratings.get(d.id) || { rating: null, review_count: 0 };
      const h = hospMap.get(d.hospital_id);
      return {
        id: d.id,
        name: userMap.get(d.user_id),
        specialization: d.specialization,
        qualification: d.qualification,
        experience_years: d.experience_years || 0,
        hospital_id: d.hospital_id,
        hospital_name: h.name,
        hospital_city: h.city,
        rating: r.rating,
        review_count: r.review_count,
      };
    })
    .sort(
      (a, b) =>
        (specRank.get(a.specialization) ?? 99) - (specRank.get(b.specialization) ?? 99) ||
        (b.rating ?? 0) - (a.rating ?? 0) ||
        b.experience_years - a.experience_years
    )
    .slice(0, limit);

  return {
    query: text.trim(),
    specializations: specializations.slice(0, 3).map((s) => ({ specialization: s, reasons: reasons.get(s) || [] })),
    doctors: list,
  };
}
