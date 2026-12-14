import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { CalendarDays, ChevronLeft, ChevronRight, Building2, Stethoscope } from 'lucide-react';
import { Badge, Empty } from './ui';
import { fmtDate } from '../lib/utils';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TONE = { Emergency: 'red', IPD: 'violet', OPD: 'blue', 'Follow-up': 'teal' };
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => String(d || '').slice(0, 10);
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const todayKey = () => {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};

export default function VisitCalendar({ encounters = [], title = 'Clinic visit calendar', subtitle }) {
  const byDate = useMemo(() => {
    const m = new Map();
    for (const e of encounters) {
      const k = dateKey(e.date);
      if (!k) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(e);
    }
    return m;
  }, [encounters]);

  const latestDate = useMemo(() => [...byDate.keys()].sort().pop(), [byDate]);
  const [view, setView] = useState(() => {
    const base = latestDate ? new Date(`${latestDate}T00:00:00`) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [picked, setPicked] = useState(latestDate || null);

  const mk = monthKey(view);
  const monthDays = useMemo(
    () => [...byDate.entries()].filter(([k]) => k.startsWith(mk)).sort(([a], [b]) => a.localeCompare(b)),
    [byDate, mk]
  );
  const monthlyVisits = monthDays.reduce((n, [, list]) => n + list.length, 0);
  const latestInMonth = monthDays.length ? monthDays[monthDays.length - 1][0] : null;
  const activeKey = picked && picked.startsWith(mk) ? picked : latestInMonth;
  const activeVisits = activeKey ? byDate.get(activeKey) || [] : [];

  const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const firstOffset = (new Date(view.getFullYear(), view.getMonth(), 1).getDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: firstOffset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const shift = (delta) => setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));
  const today = todayKey();

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-slate-900"><CalendarDays className="h-4 w-4 text-sky-600" /> {title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle || 'Highlighted days are clinic visits — click a day to see details.'}</p>
        </div>
        <Badge tone="teal">{encounters.length} visit{encounters.length === 1 ? '' : 's'} all time</Badge>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-bold text-slate-800">{MONTHS[view.getMonth()]} {view.getFullYear()}</p>
            <div className="flex items-center gap-1">
              <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100" onClick={() => { const n = new Date(); setView(new Date(n.getFullYear(), n.getMonth(), 1)); }}>Today</button>
              <button type="button" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((w) => <span key={w} className="pb-1 text-[11px] font-semibold text-slate-400">{w}</span>)}
            {cells.map((day, i) => {
              if (!day) return <span key={`x${i}`} />;
              const key = `${mk}-${pad(day)}`;
              const visits = byDate.get(key) || [];
              const active = key === activeKey;
              const isToday = key === today;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!visits.length}
                  onClick={() => setPicked(key)}
                  title={visits.length ? `${visits.length} visit${visits.length > 1 ? 's' : ''}` : 'No visit'}
                  className={clsx(
                    'relative flex h-11 flex-col items-center justify-center rounded-lg text-sm transition sm:h-12',
                    visits.length ? 'font-bold text-sky-800 ring-1 ring-sky-200 hover:ring-sky-400' : 'text-slate-400',
                    visits.length && !active && (visits.length > 1 ? 'bg-sky-100' : 'bg-sky-50'),
                    active && 'bg-gradient-to-br from-sky-600 to-teal-600 text-white shadow ring-2 ring-sky-300',
                    isToday && !active && 'outline-2 outline-offset-1 outline-sky-500'
                  )}
                >
                  {day}
                  {visits.length > 0 && (
                    <span className={clsx('mt-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold', active ? 'bg-white/25 text-white' : 'bg-sky-600 text-white')}>
                      {visits.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            <b className="text-slate-700">{monthlyVisits}</b> visit{monthlyVisits === 1 ? '' : 's'} in {MONTHS[view.getMonth()]} · {monthDays.length} day{monthDays.length === 1 ? '' : 's'} at a clinic
          </p>
        </div>

        <div className="lg:col-span-2">
          <div className="h-full rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            {activeKey ? (
              <>
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{activeKey === today ? 'Today' : fmtDate(activeKey)}</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">{activeVisits.length} visit{activeVisits.length === 1 ? '' : 's'}</p>
                <div className="mt-3 space-y-2">
                  {activeVisits.map((e) => (
                    <div key={e.id} className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center gap-2">
                        <Badge tone={TONE[e.type] || 'slate'}>{e.type}</Badge>
                        {e.vitals?.bp_sys && <span className="text-[11px] text-slate-500">{e.vitals.bp_sys}/{e.vitals.bp_dia} mmHg</span>}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-800">{e.diagnosis || e.chief_complaint || 'Visit'}</p>
                      {e.doctor_name && <p className="mt-1 flex items-center gap-1 text-xs text-slate-600"><Stethoscope className="h-3 w-3" /> Dr. {e.doctor_name}{e.specialization ? ` · ${e.specialization}` : ''}</p>}
                      {e.hospital_name && <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><Building2 className="h-3 w-3" /> {e.hospital_name}</p>}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <Empty title="No visits this month" text="Use the arrows to check other months." icon={CalendarDays} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
