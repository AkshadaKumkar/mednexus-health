import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CameraOff } from 'lucide-react';

export default function QRScanner({ onResult }) {
  const id = useRef(`qr-${Math.random().toString(36).slice(2)}`).current;
  const [err, setErr] = useState(null);
  const done = useRef(false);

  useEffect(() => {
    const scanner = new Html5Qrcode(id);
    let started = false;
    scanner
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (text) => {
        if (done.current) return;
        done.current = true;
        onResult(text);
      })
      .then(() => { started = true; })
      .catch((e) => setErr(String(e?.message || e)));
    return () => {
      if (started) scanner.stop().then(() => scanner.clear()).catch(() => {});
    };
  }, [id, onResult]);

  return (
    <div>
      <div id={id} className="mx-auto w-full max-w-sm overflow-hidden rounded-xl bg-slate-900" />
      {err && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <CameraOff className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Camera unavailable ({err}). Enter the Health ID manually instead.</span>
        </div>
      )}
    </div>
  );
}
