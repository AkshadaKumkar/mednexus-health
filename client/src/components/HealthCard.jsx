import { useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, Printer, ShieldCheck, Droplet, HeartPulse } from 'lucide-react';
import Logo from './Logo';

export const cardUrl = (token) => `${window.location.origin}/scan/${token}`;

export default function HealthCard({ patient, showActions = true }) {
  const ref = useRef(null);

  const download = async () => {
    const qr = ref.current.querySelector('canvas');
    const photo = patient.photo ? await loadImage(patient.photo) : null;
    const W = 1012, H = 638;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0369a1');
    grad.addColorStop(1, '#0f766e');
    g.fillStyle = grad;
    roundRect(g, 0, 0, W, H, 36);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.beginPath();
    g.arc(W - 80, 60, 220, 0, Math.PI * 2);
    g.fill();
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
    const a = document.createElement('a');
    a.download = `MedNexus-HealthCard-${patient.health_id}.png`;
    a.href = c.toDataURL('image/png');
    a.click();
  };

  return (
    <div>
      <div ref={ref} className="relative mx-auto aspect-[1.586] w-full max-w-lg overflow-hidden rounded-3xl bg-gradient-to-br from-sky-700 via-sky-700 to-teal-700 p-6 text-white shadow-2xl shadow-sky-900/30">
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
      {showActions && (
        <div className="no-print mt-5 flex justify-center gap-2">
          <button className="btn-primary" onClick={download}><Download className="h-4 w-4" /> Download card</button>
          <button className="btn-secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</button>
        </div>
      )}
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

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
