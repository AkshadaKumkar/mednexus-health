import { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, Printer, ShieldCheck, Droplet, HeartPulse, Phone, HeartHandshake, ScanLine } from 'lucide-react';
import Logo from './Logo';

export const cardUrl = (token) => `${window.location.origin}/scan/${token}`;

const W = 1012, H = 638;

export default function HealthCard({ patient, showActions = true, sides = 'both' }) {
  const ref = useRef(null);

  const download = async () => {
    const qr = ref.current.querySelector('canvas');
    const photo = patient.photo ? await loadImage(patient.photo) : null;
    const both = sides === 'both';
    const c = document.createElement('canvas');
    c.width = W;
    c.height = both ? H * 2 + 72 : H;
    const g = c.getContext('2d');
    if (both) {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
    }
    drawFront(g, patient, qr, photo, 0);
    if (both) drawBack(g, patient, H + 48);
    const a = document.createElement('a');
    a.download = `MedNexus-HealthCard-${patient.health_id}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  };

  return (
    <div ref={ref}>
      <div className="no-print mb-2 flex items-center justify-between">
        <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">Front</p>
      </div>
      <FrontSide patient={patient} />
      {sides === 'both' && (
        <>
          <div className="no-print mt-5 mb-2"><p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">Back</p></div>
          <BackSide patient={patient} />
        </>
      )}
      {showActions && (
        <div className="no-print mt-5 flex justify-center gap-2">
          <button className="btn-primary" onClick={download}><Download className="h-4 w-4" /> Download card</button>
          <button className="btn-secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</button>
        </div>
      )}
    </div>
  );
}

function FrontSide({ patient }) {
  return (
    <div className="relative mx-auto aspect-[1.586] w-full max-w-lg overflow-hidden rounded-3xl bg-gradient-to-br from-sky-700 via-sky-700 to-teal-700 p-6 text-white shadow-2xl shadow-sky-900/30">
      <div className="absolute -top-20 -right-16 h-64 w-64 rounded-full bg-white/10" />
      <div className="absolute -bottom-24 -left-10 h-56 w-56 rounded-full bg-teal-400/10" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-start justify-between">
          <div>
            <Logo light />
            <p className="mt-1 text-[10px] font-semibold tracking-[0.25em] text-white/70">DIGITAL HEALTH CARD</p>
          </div>
          <ShieldCheck className="h-7 w-7 text-white/70" />
        </div>
        <div className="mt-auto flex items-end justify-between gap-4">
          <div className="flex min-w-0 items-end gap-3">
            {patient.photo && <img src={patient.photo} alt={`${patient.name} photo`} className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/70 sm:h-16 sm:w-16" />}
            <div className="min-w-0">
              <p className="truncate text-xl font-bold sm:text-2xl">{patient.name}</p>
              <p className="font-mono text-base tracking-wider text-teal-100 sm:text-lg">{patient.health_id}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
                <span>DOB {patient.dob}</span>
                <span>{patient.gender}</span>
                <span className="flex items-center gap-1"><Droplet className="h-3 w-3" />{patient.blood_group || '—'}</span>
                {patient.organ_donor ? <span className="flex items-center gap-1"><HeartPulse className="h-3 w-3" />Organ donor</span> : null}
              </div>
            </div>
          </div>
          <div className="shrink-0 rounded-xl bg-white p-2 shadow-lg">
            <QRCodeCanvas value={cardUrl(patient.qr_token)} size={240} level="M" style={{ width: 104, height: 104 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function BackSide({ patient }) {
  return (
    <div className="relative mx-auto aspect-[1.586] w-full max-w-lg overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-sky-950 to-teal-900 p-5 text-white shadow-2xl shadow-slate-900/30">
      <div className="absolute -top-24 -right-20 h-64 w-64 rounded-full bg-teal-400/10" />
      <div className="absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-sky-400/10" />
      <div className="relative flex h-full flex-col">
        <div className="flex items-start justify-between">
          <div>
            <Logo light />
            <p className="mt-0.5 text-[9px] font-semibold tracking-[0.22em] text-white/70">CARD BACK · EMERGENCY & CARE</p>
          </div>
          <ScanLine className="h-6 w-6 text-white/60" />
        </div>
        <div className="mt-2.5 grid min-h-0 flex-1 grid-cols-2 gap-3 text-[10px] leading-snug">
          <div className="flex flex-col gap-2">
            <div className="rounded-lg bg-white/10 p-2.5 ring-1 ring-white/15">
              <p className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-teal-200 uppercase"><Phone className="h-3 w-3" /> Emergency contact</p>
              {patient.emergency_phone ? (
                <>
                  <p className="mt-1 text-xs font-bold">{patient.emergency_name || 'Emergency contact'}{patient.emergency_relation ? ` (${patient.emergency_relation})` : ''}</p>
                  <p className="font-mono text-[11px] text-teal-100">{patient.emergency_phone}</p>
                </>
              ) : <p className="mt-1 text-[10px] text-white/70">Not provided — update in your profile.</p>}
            </div>
            <div className="rounded-lg bg-white/10 p-2.5 ring-1 ring-white/15">
              <p className="flex items-center gap-1 text-[9px] font-bold tracking-wider text-teal-200 uppercase"><HeartHandshake className="h-3 w-3" /> First responders</p>
              <p className="mt-1 text-[10px] text-white/80">
                Blood group <b className="text-white">{patient.blood_group || '—'}</b> · Organ donor <b className="text-white">{patient.organ_donor ? 'Yes' : 'No'}</b> ·
                Emergency profile <b className={patient.emergency_public ? 'text-emerald-300' : 'text-amber-300'}>{patient.emergency_public ? 'ON' : 'OFF'}</b>
              </p>
              <p className="mt-0.5 text-[9px] text-white/60">When ON, scanning the QR shows life-saving info without login.</p>
            </div>
          </div>
          <div className="flex flex-col justify-between">
            <div>
              <p className="text-[9px] font-bold tracking-wider text-teal-200 uppercase">How to use this card</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[10px] text-white/80">
                <li>Show this card at any MedNexus hospital or lab.</li>
                <li>Staff scan the QR to identify you and request access.</li>
                <li>Records are shared only after your approval or a one-time share code.</li>
                <li>If found, return it to your emergency contact or any MedNexus hospital.</li>
              </ol>
            </div>
            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="h-5 border-b border-white/30" />
                <p className="mt-0.5 text-[8px] tracking-wider text-white/50 uppercase">Patient signature</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono text-[10px] text-teal-200">{patient.health_id}</p>
                <p className="mt-0.5 text-[8px] text-white/50">Network card · not a government ID</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawGradient(g, y) {
  const grad = g.createLinearGradient(0, y, W, y + H);
  grad.addColorStop(0, '#0369a1');
  grad.addColorStop(1, '#0f766e');
  g.fillStyle = grad;
  roundRect(g, 0, y, W, H, 36);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.08)';
  g.beginPath();
  g.arc(W - 80, y + 60, 220, 0, Math.PI * 2);
  g.fill();
}

function drawFront(g, patient, qr, photo, y) {
  g.save();
  g.translate(0, y);
  drawGradient(g, 0);
  g.fillStyle = '#fff';
  g.font = '800 44px Inter, sans-serif';
  g.fillText('MedNexus', 56, 92);
  g.font = '600 20px Inter, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillText('DIGITAL HEALTH CARD', 56, 126);
  g.fillStyle = '#fff';
  g.font = '700 46px Inter, sans-serif';
  const textX = photo ? 176 : 56;
  if (photo) {
    g.save();
    g.beginPath();
    g.arc(108, 218, 52, 0, Math.PI * 2);
    g.clip();
    g.drawImage(photo, 56, 166, 104, 104);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(108, 218, 54, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = '#fff';
  g.fillText(patient.name, textX, 260);
  g.font = '600 38px monospace';
  g.fillText(patient.health_id, textX, 320);
  g.font = '500 24px Inter, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText(`DOB ${patient.dob || '—'}   ·   ${patient.gender || ''}   ·   Blood ${patient.blood_group || '—'}`, textX, 380);
  if (patient.emergency_phone) g.fillText(`Emergency: ${patient.emergency_name} ${patient.emergency_phone}`, textX, 420);
  g.font = '500 20px Inter, sans-serif';
  g.fillText('Scan to request authorised record access · Emergency info for first responders', 56, 580);
  g.fillStyle = '#fff';
  roundRect(g, W - 336, 190, 280, 280, 20);
  g.fill();
  g.drawImage(qr, W - 316, 210, 240, 240);
  g.restore();
}

function drawBack(g, patient, y) {
  g.save();
  g.translate(0, y);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#134e4a');
  g.fillStyle = grad;
  roundRect(g, 0, 0, W, H, 36);
  g.fill();
  g.fillStyle = '#fff';
  g.font = '800 40px Inter, sans-serif';
  g.fillText('MedNexus', 56, 82);
  g.font = '600 18px Inter, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.fillText('CARD BACK · EMERGENCY & CARE', 56, 114);

  g.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(g, 56, 152, 430, 152, 20);
  g.fill();
  g.fillStyle = '#99f6e4';
  g.font = '700 16px Inter, sans-serif';
  g.fillText('EMERGENCY CONTACT', 80, 190);
  g.fillStyle = '#fff';
  g.font = '700 28px Inter, sans-serif';
  if (patient.emergency_phone) {
    const nameLine = `${patient.emergency_name || 'Emergency contact'}${patient.emergency_relation ? ` (${patient.emergency_relation})` : ''}`;
    g.fillText(nameLine.slice(0, 30), 80, 232);
    g.font = '600 26px monospace';
    g.fillText(patient.emergency_phone, 80, 272);
  } else {
    g.font = '500 24px Inter, sans-serif';
    g.fillText('Not provided', 80, 240);
  }

  g.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(g, 56, 324, 430, 170, 20);
  g.fill();
  g.fillStyle = '#99f6e4';
  g.font = '700 16px Inter, sans-serif';
  g.fillText('FIRST RESPONDERS', 80, 362);
  g.fillStyle = '#fff';
  g.font = '600 24px Inter, sans-serif';
  g.fillText(`Blood group: ${patient.blood_group || '—'}    Organ donor: ${patient.organ_donor ? 'Yes' : 'No'}`, 80, 404, 380);
  g.fillText(`Emergency profile: ${patient.emergency_public ? 'ON' : 'OFF'}`, 80, 444);
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.font = '500 18px Inter, sans-serif';
  g.fillText('When ON, scanning the QR shows life-saving info without login.', 80, 478, 380);

  g.fillStyle = '#99f6e4';
  g.font = '700 16px Inter, sans-serif';
  g.fillText('HOW TO USE THIS CARD', 530, 190);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.font = '500 19px Inter, sans-serif';
  [
    '1. Show this card at any MedNexus hospital',
    '    or lab.',
    '2. Staff scan the QR to identify you and',
    '    request access.',
    '3. Records are shared only after your approval',
    '    or a one-time share code.',
    '4. If found, return it to your emergency contact',
    '    or any MedNexus hospital.',
  ].forEach((line, i) => g.fillText(line, 530, 232 + i * 34, 426));

  g.strokeStyle = 'rgba(255,255,255,0.3)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(56, 552);
  g.lineTo(300, 552);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.font = '600 14px Inter, sans-serif';
  g.fillText('PATIENT SIGNATURE', 56, 578);

  g.textAlign = 'right';
  g.fillStyle = '#99f6e4';
  g.font = '600 22px monospace';
  g.fillText(patient.health_id, W - 56, 558);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.font = '500 14px Inter, sans-serif';
  g.fillText('Network card · not a government ID', W - 56, 582);
  g.restore();
}

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
