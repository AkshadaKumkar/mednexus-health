import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import {
  User, Hospital, Patient, Doctor, Laboratory, Consent, Encounter, Condition, Allergy, Medication,
  Immunization, Procedure, Lab, Document, Appointment, Review, Notification,
  Assignment, TestRequest,
  insert, dropAll, connectDB, UPLOAD_DIR,
} from './db.js';
import { config } from './config.js';
import { audit } from './audit.js';
import { writeEncryptedBlob } from './files.js';
import { encrypt, sha256, generateHealthId, generateHospitalCode, randomToken } from './crypto.js';

const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const dt = (n) => new Date(Date.now() + n * 864e5).toISOString();
const hash = (pw) => bcrypt.hashSync(pw, 10);

export const DEMO = {
  admin: { email: 'admin@mednexus.health', password: 'Admin@123' },
  hospital: { email: 'admin@lifeline.in', password: 'Hospital@123' },
  doctor: { email: 'dr.ananya@lifeline.in', password: 'Doctor@123' },
  doctor2: { email: 'dr.rohan@sanjeevani.in', password: 'Doctor@123' },
  lab: { email: 'lab@primedx.in', password: 'Lab@123' },
  patient: { email: 'rahul@mednexus.health', password: 'Patient@123' },
};

function minimalPdf(title, lines) {
  const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);
  const content = ['BT', '/F1 18 Tf', '50 780 Td', `(${esc(title)}) Tj`, '/F1 11 Tf', '0 -30 Td',
    ...lines.flatMap((l) => [`(${esc(l)}) Tj`, '0 -18 Td']), 'ET'].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

async function seed() {
  const sys = { ip: '127.0.0.1', user: { id: null, role: 'system', name: 'Seeder' } };
  await insert(User, { role: 'super_admin', email: DEMO.admin.email, password_hash: hash(DEMO.admin.password), name: 'Network Administrator', phone: '+91 20 4000 0000' });

  const H = {};
  const hospitals = [
    ['lifeline', 'Lifeline Multispeciality Hospital', 'MH-PUN-2011-0457', 'Multi-speciality', 'FC Road, Shivajinagar', 'Pune', 'Maharashtra', '+91 20 2553 1100', 'contact@lifeline.in', 320, 'approved'],
    ['sanjeevani', 'Sanjeevani General Hospital', 'MH-MUM-2006-1182', 'General', 'LBS Marg, Ghatkopar West', 'Mumbai', 'Maharashtra', '+91 22 2511 7700', 'info@sanjeevani.in', 450, 'approved'],
    ['navjeevan', 'Navjeevan Medical Center', 'MH-NSK-2015-0093', 'Diabetes & Endocrine', 'College Road', 'Nashik', 'Maharashtra', '+91 253 231 9900', 'care@navjeevan.in', 120, 'approved'],
    ['arogya', 'Arogya Community Clinic', 'MH-ANR-2024-0311', 'Clinic', 'Station Road', 'Ahmednagar', 'Maharashtra', '+91 241 234 5566', 'hello@arogyaclinic.in', 25, 'pending'],
  ];
  const hospitalServices = {
    lifeline: ['Emergency', 'ICU', 'Lab', 'X-Ray', 'Pharmacy', 'Operation Theatre'],
    sanjeevani: ['Emergency', 'ICU', 'X-Ray', 'Pharmacy', 'Ambulance'],
    navjeevan: ['Lab', 'Pharmacy'],
    arogya: ['X-Ray'],
  };
  for (const [key, name, reg_no, type, address, city, state, phone, email, beds, status] of hospitals) {
    H[key] = await insert(Hospital, { code: generateHospitalCode(), name, reg_no, type, address, city, state, phone, email, beds, status, services: hospitalServices[key], privacy: { doctor_view_phone: true } });
  }
  const A = {};
  const admins = [
    ['lifeline', 'Neha Gokhale', DEMO.hospital.email, 'active'],
    ['sanjeevani', 'Arjun Mehta', 'admin@sanjeevani.in', 'active'],
    ['navjeevan', 'Pooja Kale', 'admin@navjeevan.in', 'active'],
    ['arogya', 'Sanket More', 'admin@arogyaclinic.in', 'pending'],
  ];
  for (const [h, name, email, status] of admins)
    A[h] = await insert(User, { role: 'hospital_admin', email, password_hash: hash(DEMO.hospital.password), name, phone: '+91 98220 1' + String(H[h]).padStart(4, '0'), status, hospital_id: H[h] });

  const D = {};
  const doctors = [
    ['ananya', 'Ananya Kulkarni', DEMO.doctor.email, 'lifeline', 'Cardiology', 'MMC-2009-45821', 'MBBS, MD, DM (Cardiology)', 15, 'active', 'on_duty'],
    ['sameer', 'Sameer Joshi', 'dr.sameer@lifeline.in', 'lifeline', 'Emergency Medicine', 'MMC-2014-77310', 'MBBS, MD (Emergency Medicine)', 10, 'active', 'available'],
    ['rohan', 'Rohan Deshmukh', DEMO.doctor2.email, 'sanjeevani', 'General Medicine', 'MMC-2011-50277', 'MBBS, MD (Medicine)', 13, 'active', 'on_duty'],
    ['priya', 'Priya Patil', 'dr.priya@navjeevan.in', 'navjeevan', 'Endocrinology', 'MMC-2012-61904', 'MBBS, MD, DM (Endocrinology)', 12, 'active', 'available'],
    ['kavya', 'Kavya Shinde', 'dr.kavya@lifeline.in', 'lifeline', 'Pulmonology', 'MMC-2018-88412', 'MBBS, MD (Pulmonary Medicine)', 6, 'pending', 'off_duty'],
  ];
  for (const [key, name, email, h, specialization, license_no, qualification, experience_years, status, duty_status] of doctors) {
    const uid = await insert(User, { role: 'doctor', email, password_hash: hash(DEMO.doctor.password), name, phone: '+91 99700 ' + String(10000 + license_no.length * 731).slice(0, 5), status, hospital_id: H[h] });
    D[key] = { id: await insert(Doctor, { user_id: uid, hospital_id: H[h], specialization, license_no, qualification, experience_years, duty_status }), uid, hospital: H[h], name };
  }

  const B = {};
  const labId = await insert(Laboratory, {
    code: 'LAB-PUN-0001', name: 'Prime Diagnostics Laboratory', type: 'Diagnostic Laboratory',
    license_no: 'MH-LAB-2020-3318', address: 'Shop 4, Karve Road', city: 'Pune', state: 'Maharashtra',
    phone: '+91 20 2543 7788', email: DEMO.lab.email, status: 'active',
    services: ['Blood Test', 'Urine Test', 'X-Ray'],
  });
  B.prime = { id: labId, name: 'Prime Diagnostics Laboratory' };
  B.prime.uid = await insert(User, { role: 'lab', email: DEMO.lab.email, password_hash: hash(DEMO.lab.password), name: 'Prime Diagnostics Laboratory', phone: '+91 20 2543 7788', status: 'active', lab_id: labId });

  // Pending lab registration, awaiting super-admin approval (Citycare Diagnostics).
  const citycareId = await insert(Laboratory, {
    code: 'LAB-PUN-0002', name: 'Citycare Diagnostics', type: 'Diagnostic Laboratory',
    license_no: 'MH-LAB-2024-7741', address: '1st Floor, FC Road', city: 'Pune', state: 'Maharashtra',
    phone: '+91 20 4100 2211', email: 'lab@citycare.in', status: 'pending',
    services: ['Blood Test', 'Urine Test', 'Sonography', 'X-Ray'],
  });
  const citycareUid = await insert(User, { role: 'lab', email: 'lab@citycare.in', password_hash: hash(DEMO.lab.password), name: 'Citycare Diagnostics', phone: '+91 20 4100 2211', status: 'pending', lab_id: citycareId });

  const P = {};
  const patients = [
    ['rahul', 'Rahul Sharma', DEMO.patient.email, '+91 98765 43210', '1967-03-14', 'Male', 'B+', 'Flat 12, Kothrud', 'Pune', 172, 84, 'Sunita Sharma', '+91 98765 11111', 'Spouse', true],
    ['sneha', 'Sneha Pawar', 'sneha@mednexus.health', '+91 91234 56780', '1991-08-22', 'Female', 'O+', 'Andheri East', 'Mumbai', 160, 58, 'Amit Pawar', '+91 91234 22222', 'Husband', false],
    ['vikram', 'Vikram Jadhav', 'vikram@mednexus.health', '+91 90110 22334', '1954-11-02', 'Male', 'A+', 'Gangapur Road', 'Nashik', 168, 72, 'Rohit Jadhav', '+91 90110 33333', 'Son', false],
    ['meera', 'Meera Iyer', 'meera@mednexus.health', '+91 97300 44556', '1999-01-30', 'Female', 'AB-', 'Baner', 'Pune', 163, 55, 'Lakshmi Iyer', '+91 97300 44444', 'Mother', true],
  ];
  for (const [key, name, email, phone, dob, gender, blood_group, address, city, height_cm, weight_kg, en, ep, er, donor] of patients) {
    const uid = await insert(User, { role: 'patient', email, password_hash: hash(DEMO.patient.password), name, phone });
    P[key] = {
      id: await insert(Patient, { user_id: uid, health_id: generateHealthId(), qr_token: randomToken(), dob, gender, blood_group, address, city, state: 'Maharashtra', height_cm, weight_kg, emergency_name: en, emergency_phone: ep, emergency_relation: er, organ_donor: donor, emergency_public: true }),
      uid,
    };
  }

  const by = (d) => ({ added_by: D[d].uid, hospital_id: D[d].hospital, verified: true });
  const encHashes = {};
  const enc = async (p, d, daysAgo, type, complaint, diagnosis, vitals, notes, symptoms) => {
    const data = { patient_id: P[p].id, doctor_id: D[d].id, hospital_id: D[d].hospital, type, date: day(daysAgo), chief_complaint: complaint, diagnosis, symptoms, notes, vitals };
    const h = sha256(JSON.stringify({ prev: encHashes[p] || null, ...data }));
    encHashes[p] = h;
    return insert(Encounter, { ...data, hash: h });
  };

  // Rahul — diabetic hypertensive with cross-hospital history (Pune, Mumbai, Nashik)
  await insert(Condition, { patient_id: P.rahul.id, name: 'Type 2 Diabetes Mellitus', icd_code: 'E11.9', chronic: true, onset_date: '2014-06-01', ...by('priya') });
  await insert(Condition, { patient_id: P.rahul.id, name: 'Essential Hypertension', icd_code: 'I10', chronic: true, onset_date: '2016-02-10', ...by('ananya') });
  await insert(Condition, { patient_id: P.rahul.id, name: 'Dyslipidaemia', icd_code: 'E78.5', chronic: true, onset_date: '2019-09-12', ...by('ananya') });
  await insert(Condition, { patient_id: P.rahul.id, name: 'Acute Bronchitis', icd_code: 'J20.9', status: 'resolved', onset_date: day(200), ...by('rohan') });
  await insert(Allergy, { patient_id: P.rahul.id, substance: 'Penicillin', reaction: 'Anaphylaxis, urticaria', severity: 'severe', ...by('rohan') });
  await insert(Allergy, { patient_id: P.rahul.id, substance: 'Shellfish', reaction: 'Skin rash', severity: 'mild', added_by: P.rahul.uid, verified: false });
  const meds = [
    ['Metformin', '1000 mg', 'Twice daily', 'Long term', 'After meals', 'priya', 400],
    ['Telmisartan', '40 mg', 'Once daily', 'Long term', 'Morning', 'ananya', 300],
    ['Atorvastatin', '20 mg', 'Once daily at night', 'Long term', null, 'ananya', 300],
    ['Aspirin', '75 mg', 'Once daily', 'Long term', 'After lunch', 'ananya', 90],
    ['Glimepiride', '1 mg', 'Once daily', 'Long term', 'Before breakfast', 'priya', 60],
  ];
  for (const [name, dosage, frequency, duration, instructions, d, ago] of meds)
    await insert(Medication, { patient_id: P.rahul.id, name, dosage, frequency, duration, instructions, start_date: day(ago), ...by(d) });
  await insert(Medication, { patient_id: P.rahul.id, name: 'Azithromycin', dosage: '500 mg', frequency: 'Once daily', duration: '3 days', status: 'completed', start_date: day(200), end_date: day(197), ...by('rohan') });
  await insert(Immunization, { patient_id: P.rahul.id, vaccine: 'Influenza (Quadrivalent)', date: day(420), dose: 'Annual', ...by('rohan') });
  await insert(Immunization, { patient_id: P.rahul.id, vaccine: 'COVID-19 (Covishield)', date: '2021-08-10', dose: 'Booster', added_by: P.rahul.uid, verified: false });
  await insert(Immunization, { patient_id: P.rahul.id, vaccine: 'Pneumococcal (PCV13)', date: day(380), dose: '1', ...by('rohan') });
  await insert(Procedure, { patient_id: P.rahul.id, name: 'Laparoscopic Cholecystectomy', date: '2018-11-05', notes: 'Uneventful recovery', ...by('rohan') });
  await insert(Procedure, { patient_id: P.rahul.id, name: 'Coronary Angiography', date: day(95), notes: 'Non-obstructive CAD, medical management advised', ...by('ananya') });

  const rv = [
    [360, 'priya', 'Follow-up', 'Routine diabetes review', 'Type 2 DM — suboptimal control', { bp_sys: 152, bp_dia: 94, pulse: 84, temp: 98.4, spo2: 98, glucose: 212, weight: 88 }, 'HbA1c high. Added glimepiride trial, diet counselling.'],
    [290, 'ananya', 'OPD', 'Headache and high BP readings at home', 'Essential hypertension, uncontrolled', { bp_sys: 158, bp_dia: 96, pulse: 80, temp: 98.2, spo2: 98, glucose: 176, weight: 87 }, 'Telmisartan increased to 40 mg. Lipid profile ordered.'],
    [200, 'rohan', 'OPD', 'Productive cough and fever for 5 days', 'Acute bronchitis', { bp_sys: 142, bp_dia: 88, pulse: 96, temp: 100.8, spo2: 95, glucose: 168, weight: 86 }, 'Penicillin allergy noted — azithromycin prescribed. Chest X-ray clear.'],
    [95, 'ananya', 'IPD', 'Exertional chest discomfort', 'Stable angina — non-obstructive CAD', { bp_sys: 138, bp_dia: 86, pulse: 76, temp: 98.4, spo2: 97, glucose: 150, weight: 85 }, 'Angiography: non-obstructive CAD. Aspirin 75 mg started. TMT advised.'],
    [60, 'priya', 'Follow-up', 'Diabetes review', 'Type 2 DM — improving', { bp_sys: 134, bp_dia: 84, pulse: 74, temp: 98.1, spo2: 98, glucose: 138, weight: 84 }, 'HbA1c improving. Continue regimen.'],
    [12, 'ananya', 'Follow-up', 'Routine cardiac follow-up', 'Hypertension — controlled', { bp_sys: 128, bp_dia: 82, pulse: 72, temp: 98.2, spo2: 98, glucose: 126, weight: 84 }, 'Doing well. Continue current medications. Review in 3 months.'],
  ];
  for (const [ago, d, type, c, dx, v, n] of rv) await enc('rahul', d, ago, type, c, dx, v, n);
  const labs = [
    ['HbA1c', 8.4, '%', 4, 5.6, 360, 'priya'], ['Fasting Blood Sugar', 186, 'mg/dL', 70, 100, 360, 'priya'],
    ['LDL Cholesterol', 162, 'mg/dL', 0, 100, 290, 'ananya'], ['Total Cholesterol', 236, 'mg/dL', 0, 200, 290, 'ananya'], ['Serum Creatinine', 1.0, 'mg/dL', 0.7, 1.3, 290, 'ananya'],
    ['Haemoglobin', 13.9, 'g/dL', 13, 17, 200, 'rohan'], ['WBC Count', 12800, '/µL', 4000, 11000, 200, 'rohan'],
    ['Troponin I', 0.01, 'ng/mL', 0, 0.04, 95, 'ananya'], ['HbA1c', 7.6, '%', 4, 5.6, 95, 'priya'],
    ['HbA1c', 7.1, '%', 4, 5.6, 60, 'priya'], ['Fasting Blood Sugar', 132, 'mg/dL', 70, 100, 60, 'priya'],
    ['HbA1c', 7.0, '%', 4, 5.6, 30, 'priya'], ['Fasting Blood Sugar', 128, 'mg/dL', 70, 100, 30, 'priya'],
    ['LDL Cholesterol', 104, 'mg/dL', 0, 100, 12, 'ananya'], ['Serum Creatinine', 1.1, 'mg/dL', 0.7, 1.3, 12, 'ananya'], ['Potassium', 4.6, 'mmol/L', 3.5, 5.1, 12, 'ananya'],
  ];
  for (const [test_name, value, unit, ref_low, ref_high, ago, d] of labs)
    await insert(Lab, { patient_id: P.rahul.id, test_name, value, unit, ref_low, ref_high, flag: value < ref_low ? 'low' : value > ref_high ? 'high' : 'normal', date: day(ago), ...by(d) });

  // Sneha — asthma, sulfa allergy
  await insert(Condition, { patient_id: P.sneha.id, name: 'Bronchial Asthma', icd_code: 'J45.9', chronic: true, onset_date: '2005-01-01', ...by('rohan') });
  await insert(Condition, { patient_id: P.sneha.id, name: 'Hypothyroidism', icd_code: 'E03.9', chronic: true, onset_date: '2020-04-01', ...by('rohan') });
  await insert(Allergy, { patient_id: P.sneha.id, substance: 'Sulfa drugs', reaction: 'Stevens-Johnson syndrome', severity: 'severe', ...by('rohan') });
  await insert(Allergy, { patient_id: P.sneha.id, substance: 'Dust mites', reaction: 'Wheezing', severity: 'moderate', ...by('rohan') });
  await insert(Medication, { patient_id: P.sneha.id, name: 'Budesonide/Formoterol inhaler', dosage: '200/6 mcg', frequency: 'Twice daily', route: 'Inhalation', start_date: day(500), ...by('rohan') });
  await insert(Medication, { patient_id: P.sneha.id, name: 'Levothyroxine', dosage: '50 mcg', frequency: 'Once daily', instructions: 'Empty stomach', start_date: day(700), ...by('rohan') });
  await insert(Medication, { patient_id: P.sneha.id, name: 'Salbutamol inhaler', dosage: '100 mcg', frequency: 'SOS', route: 'Inhalation', start_date: day(500), ...by('rohan') });
  await enc('sneha', 'rohan', 150, 'Emergency', 'Acute breathlessness and wheeze', 'Acute exacerbation of asthma', { bp_sys: 124, bp_dia: 80, pulse: 112, temp: 98.6, spo2: 91, resp_rate: 26 }, 'Nebulised salbutamol + ipratropium, IV hydrocortisone. Discharged after 6 hours.');
  await enc('sneha', 'rohan', 30, 'Follow-up', 'Asthma review', 'Bronchial asthma — well controlled', { bp_sys: 116, bp_dia: 76, pulse: 82, temp: 98.2, spo2: 98 }, 'Inhaler technique reviewed. TSH due.');
  await insert(Lab, { patient_id: P.sneha.id, test_name: 'TSH', value: 6.8, unit: 'mIU/L', ref_low: 0.4, ref_high: 4.0, flag: 'high', date: day(30), ...by('rohan') });
  await insert(Immunization, { patient_id: P.sneha.id, vaccine: 'Influenza (Quadrivalent)', date: day(60), dose: 'Annual', ...by('rohan') });

  // Vikram — elderly, CKD + CAD on warfarin
  await insert(Condition, { patient_id: P.vikram.id, name: 'Chronic Kidney Disease Stage 3', icd_code: 'N18.3', chronic: true, onset_date: '2019-05-01', ...by('ananya') });
  await insert(Condition, { patient_id: P.vikram.id, name: 'Coronary Artery Disease', icd_code: 'I25.1', chronic: true, onset_date: '2017-03-01', ...by('ananya') });
  await insert(Condition, { patient_id: P.vikram.id, name: 'Atrial Fibrillation', icd_code: 'I48.9', chronic: true, onset_date: '2021-07-01', ...by('ananya') });
  await insert(Allergy, { patient_id: P.vikram.id, substance: 'Iodine contrast', reaction: 'Bronchospasm', severity: 'severe', ...by('ananya') });
  for (const [name, dosage, frequency] of [['Warfarin', '3 mg', 'Once daily'], ['Metoprolol', '25 mg', 'Twice daily'], ['Furosemide', '40 mg', 'Once daily'], ['Atorvastatin', '40 mg', 'Once daily'], ['Pantoprazole', '40 mg', 'Once daily'], ['Calcium carbonate', '500 mg', 'Twice daily']])
    await insert(Medication, { patient_id: P.vikram.id, name, dosage, frequency, start_date: day(400), ...by('ananya') });
  await enc('vikram', 'ananya', 120, 'IPD', 'Palpitations and breathlessness', 'AF with rapid ventricular rate', { bp_sys: 148, bp_dia: 92, pulse: 128, temp: 98.4, spo2: 93 }, 'Rate controlled. INR monitoring advised.');
  await enc('vikram', 'sameer', 20, 'Emergency', 'Fall at home, giddiness', 'Syncope — orthostatic hypotension', { bp_sys: 96, bp_dia: 60, pulse: 58, temp: 98.0, spo2: 95 }, 'Break-glass access used: patient unresponsive on arrival. Furosemide dose reduced.');
  for (const [t, v, u, lo, hi, ago] of [['Serum Creatinine', 2.1, 'mg/dL', 0.7, 1.3, 120], ['eGFR', 38, 'mL/min/1.73m²', 60, 120, 120], ['INR', 3.6, '', 2, 3, 20], ['Potassium', 5.4, 'mmol/L', 3.5, 5.1, 20], ['Haemoglobin', 10.8, 'g/dL', 13, 17, 20]])
    await insert(Lab, { patient_id: P.vikram.id, test_name: t, value: v, unit: u, ref_low: lo, ref_high: hi, flag: v < lo ? 'low' : v > hi ? (t === 'INR' ? 'critical' : 'high') : 'normal', date: day(ago), ...by('ananya') });

  // Meera — young, healthy
  await insert(Immunization, { patient_id: P.meera.id, vaccine: 'HPV (Gardasil 9)', date: '2018-06-01', dose: '3', added_by: P.meera.uid, verified: false });
  await insert(Allergy, { patient_id: P.meera.id, substance: 'Ibuprofen', reaction: 'Angioedema', severity: 'moderate', added_by: P.meera.uid, verified: false });

  // Consents
  const consent = (p, d, extra) => insert(Consent, { patient_id: P[p].id, doctor_id: D[d].id, hospital_id: D[d].hospital, status: 'approved', purpose: 'Ongoing care', decided_at: dt(-30), expires_at: dt(60), ...extra });
  await consent('rahul', 'ananya', { purpose: 'Cardiology follow-up' });
  await consent('rahul', 'rohan', { purpose: 'General medicine consultation', expires_at: dt(20) });
  await consent('rahul', 'priya', { status: 'pending', purpose: 'Diabetes review — Navjeevan Medical Center', decided_at: null, expires_at: null, requested_days: 30 });
  await consent('sneha', 'rohan', { purpose: 'Asthma management' });
  await consent('vikram', 'ananya', { purpose: 'Cardiac and renal care' });
  await consent('vikram', 'sameer', { emergency: true, purpose: 'EMERGENCY ACCESS', reason: 'Patient brought unresponsive after fall; need medication & allergy history', decided_at: dt(-20), expires_at: dt(-19) });
  await consent('sneha', 'ananya', { status: 'revoked', purpose: 'Second opinion', decided_at: dt(-5) });

  // Emergency walk-in with an incomplete record — completed at the front desk or linked later.
  const emergencyUid = await insert(User, { role: 'patient', email: `emergency.${Date.now()}@mednexus.local`, password_hash: hash(randomToken(9)), name: 'Unidentified Male (approx. 45)', phone: '+91 90000 00000', status: 'incomplete' });
  await insert(Patient, { user_id: emergencyUid, health_id: generateHealthId(), qr_token: randomToken(), dob: null, gender: 'Male', blood_group: 'Unknown', incomplete: true, emergency: true, registered_by_hospital: H.lifeline });

  // Front-desk assignments — identity + visit context only until the patient consents.
  await insert(Assignment, { patient_id: P.sneha.id, doctor_id: D.sameer.id, hospital_id: H.lifeline, assigned_by: A.lifeline, status: 'active' });
  await insert(Assignment, { patient_id: P.rahul.id, doctor_id: D.sameer.id, hospital_id: H.lifeline, assigned_by: A.lifeline, status: 'active' });

  // Doctor-ordered lab test waiting for the selected lab to pick it up.
  await insert(TestRequest, {
    patient_id: P.rahul.id, doctor_id: D.ananya.id, hospital_id: H.lifeline, lab_id: labId, test_type: 'Blood Test',
    prescription_text: 'CBC, LFT and Thyroid profile. Patient advised fasting 8–10 hours before sample collection. Follow-up with reports in 5 days.',
    status: 'pending',
  });

  // Appointments
  await insert(Appointment, { patient_id: P.rahul.id, hospital_id: H.lifeline, doctor_id: D.ananya.id, date: day(-3), time: '10:30', department: 'Cardiology', reason: 'Quarterly cardiac review', status: 'confirmed' });
  await insert(Appointment, { patient_id: P.rahul.id, hospital_id: H.navjeevan, date: day(-10), time: '11:00', department: 'Endocrinology', reason: 'HbA1c review', status: 'requested' });
  await insert(Appointment, { patient_id: P.meera.id, hospital_id: H.lifeline, date: day(-2), time: '16:00', department: 'General Medicine', reason: 'Recurring migraine', status: 'requested' });
  await insert(Appointment, { patient_id: P.vikram.id, hospital_id: H.lifeline, doctor_id: D.ananya.id, date: day(0), time: '12:00', department: 'Cardiology', reason: 'INR and AF review', status: 'confirmed' });
  const snehaRohanVisit = await insert(Appointment, { patient_id: P.sneha.id, hospital_id: H.sanjeevani, doctor_id: D.rohan.id, date: day(30), time: '09:30', department: 'Medicine', reason: 'Asthma review', status: 'completed' });
  const rahulAnanyaVisit = await insert(Appointment, { patient_id: P.rahul.id, hospital_id: H.lifeline, doctor_id: D.ananya.id, date: day(75), time: '10:00', department: 'Cardiology', reason: 'Cardiac follow-up', status: 'completed' });
  const rahulRohanVisit = await insert(Appointment, { patient_id: P.rahul.id, hospital_id: H.sanjeevani, doctor_id: D.rohan.id, date: day(20), time: '11:30', department: 'General Medicine', reason: 'Fever and fatigue', status: 'completed' });
  const vikramAnanyaVisit = await insert(Appointment, { patient_id: P.vikram.id, hospital_id: H.lifeline, doctor_id: D.ananya.id, date: day(45), time: '09:00', department: 'Cardiology', reason: 'Echocardiography review', status: 'completed' });
  const meeraSameerVisit = await insert(Appointment, { patient_id: P.meera.id, hospital_id: H.lifeline, doctor_id: D.sameer.id, date: day(15), time: '17:00', department: 'Emergency Medicine', reason: 'Severe migraine', status: 'completed' });
  const meeraRohanVisit = await insert(Appointment, { patient_id: P.meera.id, hospital_id: H.sanjeevani, doctor_id: D.rohan.id, date: day(90), time: '10:15', department: 'General Medicine', reason: 'Annual health checkup', status: 'completed' });

  // Verified reviews (each tied to a completed appointment)
  await insert(Review, { patient_id: P.rahul.id, doctor_id: D.ananya.id, hospital_id: H.lifeline, appointment_id: rahulAnanyaVisit, rating: 5, comment: 'Very clear explanation of my angiogram report. Took time to adjust my BP medicines and answered all questions.', created_at: dt(74) });
  await insert(Review, { patient_id: P.rahul.id, doctor_id: D.rohan.id, hospital_id: H.sanjeevani, appointment_id: rahulRohanVisit, rating: 4, comment: 'Thorough check-up and sensible advice. Waiting time at the hospital was long, but the consultation itself was good.', created_at: dt(19) });
  await insert(Review, { patient_id: P.sneha.id, doctor_id: D.rohan.id, hospital_id: H.sanjeevani, appointment_id: snehaRohanVisit, rating: 5, comment: 'Explained the asthma action plan in simple Marathi and Hindi. Inhaler technique was corrected patiently.', created_at: dt(29) });
  await insert(Review, { patient_id: P.vikram.id, doctor_id: D.ananya.id, hospital_id: H.lifeline, appointment_id: vikramAnanyaVisit, rating: 4, comment: 'Reviewed my echo and INR carefully and coordinated with my nephrologist.', created_at: dt(44) });
  await insert(Review, { patient_id: P.meera.id, doctor_id: D.sameer.id, hospital_id: H.lifeline, appointment_id: meeraSameerVisit, rating: 4, comment: 'Handled my migraine attack quickly and gave clear warning signs to watch for.', created_at: dt(14) });
  await insert(Review, { patient_id: P.meera.id, doctor_id: D.rohan.id, hospital_id: H.sanjeevani, appointment_id: meeraRohanVisit, rating: 5, comment: 'My annual checkup was thorough and the doctor followed up with lab results personally.', created_at: dt(89) });

  // Encrypted sample document
  const pdf = minimalPdf('Lipid Profile Report - Lifeline Diagnostics', [
    'Patient: Rahul Sharma        Age/Sex: 59/M', `Date: ${day(12)}        Ref: Dr. Ananya Kulkarni`, '',
    'Total Cholesterol      182 mg/dL     (<200)', 'LDL Cholesterol        104 mg/dL     (<100)  H', 'HDL Cholesterol         44 mg/dL     (>40)',
    'Triglycerides          168 mg/dL     (<150)  H', '', 'Impression: LDL marginally above target. Continue statin.', '', 'This is a computer generated report.',
  ]);
  const { data, iv, tag } = encrypt(pdf);
  const storage = `seed-${randomToken(6)}.enc`;
  await writeEncryptedBlob(storage, data);
  await insert(Document, { patient_id: P.rahul.id, uploaded_by: D.ananya.uid, hospital_id: H.lifeline, category: 'lab_report', title: 'Lipid Profile Report', doc_date: day(12), filename: 'lipid-profile.pdf', mime: 'application/pdf', size: pdf.length, storage_name: storage, iv, tag, sha256: sha256(pdf), verified: true, verified_by: D.ananya.uid });

  // Lab report uploaded by Prime Diagnostics (patient walked in with their health card)
  const labPdf = minimalPdf('Complete Blood Count - Prime Diagnostics Laboratory', [
    'Patient: Rahul Sharma        Health ID: ' + (await Patient.findOne({ id: P.rahul.id }).select('health_id').lean()).health_id,
    `Date: ${day(40)}        Sample: Venous blood`, '',
    'Hemoglobin             13.4 g/dL      (13.0 - 17.0)', 'Total WBC              7,800 /uL      (4,000 - 11,000)',
    'Platelets              2.1 lakhs/uL   (1.5 - 4.1)', 'Fasting Glucose        142 mg/dL      (70 - 100)  H', '',
    'Impression: Fasting glucose above range. HbA1c advised.', '', 'Verified by Prime Diagnostics Laboratory.',
  ]);
  const labEnc = encrypt(labPdf);
  const labStorage = `seed-${randomToken(6)}.enc`;
  await writeEncryptedBlob(labStorage, labEnc.data);
  const labDocId = await insert(Document, {
    patient_id: P.rahul.id, uploaded_by: B.prime.uid, lab_id: labId, hospital_id: null,
    category: 'lab_report', title: 'Complete Blood Count (CBC)', doc_date: day(40), filename: 'cbc-report.pdf',
    mime: 'application/pdf', size: labPdf.length, storage_name: labStorage, iv: labEnc.iv, tag: labEnc.tag,
    sha256: sha256(labPdf), verified: true, verified_by: B.prime.uid,
  });
  await insert(TestRequest, {
    patient_id: P.rahul.id, doctor_id: D.rohan.id, hospital_id: H.sanjeevani, test_type: 'Blood Test',
    prescription_text: 'Complete blood count to evaluate fatigue and fasting glucose. Fasting sample preferred.',
    status: 'completed', lab_id: labId, report_document_id: labDocId,
    created_at: dt(-41), updated_at: dt(-40),
  });
  for (const [test_name, value, unit, ref_low, ref_high] of [
    ['Hemoglobin', 13.4, 'g/dL', 13.0, 17.0], ['Total WBC', 7800, '/uL', 4000, 11000],
    ['Platelets', 210000, '/uL', 150000, 410000], ['Fasting Glucose', 142, 'mg/dL', 70, 100],
  ]) {
    await insert(Lab, { patient_id: P.rahul.id, added_by: B.prime.uid, hospital_id: null, verified: true, test_name, value, unit, ref_low, ref_high, flag: value < ref_low ? 'low' : value > ref_high ? 'high' : 'normal', date: day(40) });
  }

  // Notifications
  await insert(Notification, { user_id: P.rahul.uid, type: 'consent', title: 'Access request', body: 'Dr. Priya Patil requests access to your records: "Diabetes review — Navjeevan Medical Center"', link: '/patient/consents' });
  await insert(Notification, { user_id: P.vikram.uid, type: 'emergency', title: 'Emergency access to your records', body: 'Dr. Sameer Joshi used emergency access after your fall. Access has expired.', link: '/patient/consents', read: true });
  await insert(Notification, { user_id: P.rahul.uid, type: 'info', title: 'Lab report uploaded', body: 'Prime Diagnostics Laboratory uploaded "Complete Blood Count (CBC)" with 4 test results to your profile.', link: '/patient/records', read: true });
  await insert(Notification, { user_id: P.rahul.uid, type: 'info', title: 'Lab test ordered', body: 'Dr. Ananya Kulkarni ordered a Blood Test. Visit any network lab with your health card.', link: '/patient/records' });
  await insert(Notification, { user_id: B.prime.uid, type: 'info', title: 'New test request', body: 'Dr. Ananya Kulkarni requested a Blood Test. Open Requested Tests to view the prescription.', link: '/lab/requests' });
  await insert(Notification, { user_id: D.sameer.uid, type: 'info', title: 'Patient assigned to you', body: 'Sneha Pawar was assigned to you by the front desk. Request record consent to review her history.', link: '/doctor/patients' });
  await insert(Notification, { user_id: citycareUid, type: 'info', title: 'Registration submitted', body: 'Citycare Diagnostics is awaiting network approval. You can sign in once approved.', link: '/lab' });

  // Audit ledger entries (after the graph exists so the chain reads committed rows)
  const doc = async (k) => User.findOne({ email: k }).select('id name role hospital_id').lean();
  const a = await doc(DEMO.doctor.email);
  const rahul = await Patient.findOne({ user_id: P.rahul.uid }).select('id').lean();
  const vikram = await Patient.findOne({ user_id: P.vikram.uid }).select('id').lean();
  const sameer = await doc('dr.sameer@lifeline.in');
  const rohan = await doc(DEMO.doctor2.email);
  const prime = await doc(DEMO.lab.email);
  await audit(sys, 'SYSTEM_INITIALISED', { details: { version: '1.0.0' } });
  await audit({ ip: '10.0.0.21', user: a }, 'CONSENT_REQUESTED', { patientId: rahul.id, entity: 'consent' });
  await audit({ ip: '10.0.0.21', user: a }, 'RECORD_VIEWED', { patientId: rahul.id, entity: 'patient', entityId: rahul.id, details: { mode: 'consent' } });
  await audit({ ip: '10.0.0.21', user: a }, 'ENCOUNTER_CREATED', { patientId: rahul.id, entity: 'encounter', details: { type: 'Follow-up', diagnosis: 'Hypertension — controlled' } });
  await audit({ ip: '10.0.8.4', user: rohan }, 'RECORD_VIEWED', { patientId: rahul.id, entity: 'patient', entityId: rahul.id, details: { mode: 'consent' } });
  await audit({ ip: '10.0.0.33', user: sameer }, 'EMERGENCY_ACCESS', { patientId: vikram.id, entity: 'consent', emergency: true, details: { reason: 'Patient brought unresponsive after fall; need medication & allergy history', hours: 24 } });
  await audit({ ip: '10.0.0.33', user: sameer }, 'RECORD_VIEWED', { patientId: vikram.id, entity: 'patient', emergency: true, details: { mode: 'emergency' } });
  await audit({ ip: '10.0.4.12', user: prime }, 'LAB_REPORT_UPLOADED', { patientId: rahul.id, entity: 'document', entityId: labDocId, details: { title: 'Complete Blood Count (CBC)', tests: 4, lab: B.prime.name } });
  await audit({ ip: '10.0.0.21', user: a }, 'TEST_REQUESTED', { patientId: rahul.id, entity: 'test_request', details: { test_type: 'Blood Test' } });
  await audit({ ip: '10.0.0.12', user: await doc(DEMO.hospital.email) }, 'PATIENT_ASSIGNED', { patientId: P.sneha.id, entity: 'assignment', details: { doctor: 'Sameer Joshi' } });
}

export async function seedIfEmpty() {
  if ((await User.countDocuments()) > 0) return;
  await seed();
  printDemo();
}

function printDemo() {
  console.log('\n  Demo data loaded. Sign in with:');
  for (const [k, v] of Object.entries(DEMO)) console.log(`   ${k.padEnd(9)} ${v.email.padEnd(28)} ${v.password}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await connectDB(config.mongoUri);
  await dropAll();
  for (const f of fs.readdirSync(UPLOAD_DIR)) fs.unlinkSync(path.join(UPLOAD_DIR, f));
  await seed();
  printDemo();
  await mongoose.connection.close();
}
