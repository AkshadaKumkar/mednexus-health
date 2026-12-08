import { useEffect, useState } from 'react';
import { Sparkles, RefreshCw, AlertTriangle, ListChecks, Lightbulb, Gauge } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../lib/api';
import { Spinner, Badge } from './ui';

export default function AISummary({ patientId, compact = false }) {
  const [s, setS] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      setS(await api.get(`/patients/${patientId}/summary`));
      setErr(null);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  const riskTone = { High: 'from-rose-500 to-orange-500', Moderate: 'from-amber-400 to-orange-400', Low: 'from-emerald-500 to-teal-500' };

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-violet-100 bg-gradient-to-r from-violet-50 via-sky-50 to-teal-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-sky-500 text-white"><Sparkles className="h-4 w-4" /></div>
          <div>
            <p className="text-sm font-semibold text-slate-900">AI Clinical Summary</p>
            <p className="text-[11px] text-slate-500">{s ? s.engine : 'Generating…'} · decision support only</p>
          </div>
        </div>
        <button onClick={load} disabled={loading} className="btn-ghost btn-sm no-print"><RefreshCw className={clsx('h-3.5 w-3.5', loading && 'animate-spin')} /> Regenerate</button>
      </div>
      {loading && !s ? (
        <div className="flex items-center gap-3 p-6 text-sm text-slate-500"><Spinner /> Analysing records across the network…</div>
      ) : err ? (
        <p className="p-5 text-sm text-rose-600">{err}</p>
      ) : (
        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-4 sm:flex-row">
            <div className={clsx('flex shrink-0 items-center gap-3 rounded-xl bg-gradient-to-br p-4 text-white sm:w-44 sm:flex-col sm:items-start', riskTone[s.risk.level])}>
              <Gauge className="h-6 w-6" />
              <div>
                <p className="text-[10px] font-semibold tracking-widest uppercase opacity-90">Risk level</p>
                <p className="text-2xl font-extrabold">{s.risk.level}</p>
                <p className="text-xs opacity-90">Score {s.risk.score}{s.risk.bmi ? ` · BMI ${s.risk.bmi}` : ''}</p>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-semibold text-violet-700">{s.headline}</p>
              <p className="text-sm leading-relaxed text-slate-700">{s.narrative}</p>
            </div>
          </div>
          {s.alerts.length > 0 && (
            <div className="space-y-2">
              {s.alerts.map((a, i) => (
                <div key={i} className={clsx('flex items-start gap-2 rounded-lg border px-3 py-2 text-sm', a.level === 'critical' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-amber-200 bg-amber-50 text-amber-800')}>
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span><b className="uppercase">{a.type}</b> — {a.message}</span>
                </div>
              ))}
            </div>
          )}
          {!compact && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase"><ListChecks className="h-4 w-4" /> Key points</p>
                <ul className="space-y-1.5 text-sm text-slate-700">{s.keyPoints.map((k) => <li key={k} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />{k}</li>)}</ul>
                {s.risk.factors.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">{s.risk.factors.map((f) => <Badge key={f} tone="amber">{f}</Badge>)}</div>
                )}
              </div>
              <div className="rounded-xl bg-teal-50/60 p-4">
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-teal-700 uppercase"><Lightbulb className="h-4 w-4" /> Suggested next steps</p>
                <ul className="space-y-1.5 text-sm text-slate-700">{s.recommendations.map((k) => <li key={k} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />{k}</li>)}</ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
