import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Stethoscope, Sparkles, Star, MapPin, Search, BadgeCheck, MessageSquare, CalendarCheck } from 'lucide-react';
import { api } from '../../lib/api';
import { useFetch, fmtDate } from '../../lib/utils';
import { PageHeader, Spinner, Badge, Avatar, Alert } from '../../components/ui';

function Stars({ rating, size = 'h-4 w-4' }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={rating ? `${rating} out of 5` : 'No ratings yet'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${size} ${rating && n <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
      ))}
    </span>
  );
}

function StarPicker({ value, onChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} className="p-0.5" aria-label={`${n} star${n > 1 ? 's' : ''}`}>
          <Star className={`h-6 w-6 transition ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-300'}`} />
        </button>
      ))}
      <span className="ml-2 text-sm font-semibold text-slate-600">{value ? `${value}/5` : 'Select rating'}</span>
    </div>
  );
}

export default function PatientCare() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openDoc, setOpenDoc] = useState(null);
  const [reviews, setReviews] = useState({});
  const { data: eligible, reload: reloadEligible } = useFetch('/reviews/eligible');

  const loadRec = async (query) => {
    setLoading(true);
    try {
      setRes(await api.get(`/recommendations${query ? `?q=${encodeURIComponent(query)}` : ''}`));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRec('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const find = (e) => {
    e.preventDefault();
    setOpenDoc(null);
    loadRec(q.trim());
  };

  const toggleReviews = async (id) => {
    if (openDoc === id) return setOpenDoc(null);
    setOpenDoc(id);
    if (!reviews[id]) {
      try {
        const data = await api.get(`/reviews/doctor/${id}`);
        setReviews((prev) => ({ ...prev, [id]: data }));
      } catch (e) {
        toast.error(e.message);
      }
    }
  };

  const onReviewed = () => {
    reloadEligible();
    loadRec(q.trim());
  };

  return (
    <div>
      <PageHeader
        title="Care & Doctors"
        subtitle="Find the right specialist by symptoms — ranked by verified patient ratings"
        icon={Stethoscope}
      />

      <form onSubmit={find} className="card mb-6 p-5">
        <label className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Sparkles className="h-4 w-4 text-violet-500" /> AI Doctor Recommendation
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Describe your problem, e.g. chest pain and high blood pressure, or 'thyroid and diabetes'"
              value={q}
              maxLength={500}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <button className="btn-primary" disabled={loading}>{loading ? <Spinner className="h-4 w-4 text-white" /> : <Search className="h-4 w-4" />} Find specialist</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Leave blank to match against your active conditions. Recommendations use a rule-based specialty map plus real ratings from verified patients — it is guidance, not a diagnosis.
        </p>
      </form>

      {loading && !res ? (
        <div className="card flex items-center gap-3 p-6 text-sm text-slate-500"><Spinner /> Analysing your records across the network…</div>
      ) : res ? (
        <>
          {res.basis === 'conditions' && res.conditions?.length > 0 && (
            <p className="mb-4 text-sm text-slate-600">Matched from your active conditions: <b>{res.conditions.join(', ')}</b>.</p>
          )}
          <div className="mb-5 flex flex-wrap gap-2">
            {res.specializations.map((s) => (
              <span key={s.specialization} title={s.reasons.join(' · ')} className="inline-flex items-center rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-200">
                {s.specialization}
              </span>
            ))}
          </div>

          {res.doctors.length === 0 ? (
            <Alert tone="amber" title="No matching doctors in the network yet">Try a different description, or book a General Medicine appointment — a physician can refer you onward.</Alert>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {res.doctors.map((d) => (
                <div key={d.id} className="card overflow-hidden">
                  <div className="flex gap-4 p-5">
                    <Avatar name={d.name} className="h-12 w-12 text-base" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">Dr. {d.name}</p>
                          <p className="text-xs text-slate-500">{d.qualification}</p>
                        </div>
                        <Badge tone="blue">{d.specialization}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {d.hospital_name}, {d.hospital_city}</span>
                        <span>{d.experience_years} yrs experience</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Stars rating={d.rating} />
                        <span className="text-xs text-slate-600">
                          {d.rating ? `${d.rating.toFixed(1)} · ${d.review_count} verified review${d.review_count === 1 ? '' : 's'}` : 'No ratings yet'}
                        </span>
                        <button type="button" onClick={() => toggleReviews(d.id)} className="ml-auto text-xs font-semibold text-sky-600 hover:underline">
                          <MessageSquare className="mr-1 inline h-3.5 w-3.5" />Reviews
                        </button>
                      </div>
                    </div>
                  </div>
                  {openDoc === d.id && (
                    <div className="border-t border-slate-100 bg-slate-50/60 p-4">
                      {!reviews[d.id] ? (
                        <div className="flex items-center gap-2 text-sm text-slate-500"><Spinner className="h-4 w-4" /> Loading reviews…</div>
                      ) : reviews[d.id].reviews.length === 0 ? (
                        <p className="text-sm text-slate-500">No verified reviews yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {reviews[d.id].reviews.slice(0, 6).map((rv) => (
                            <div key={rv.id} className="rounded-lg bg-white p-3 ring-1 ring-slate-200">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold text-slate-800">{rv.patient_name}</span>
                                  <Badge tone="green" icon={BadgeCheck}>Verified visit</Badge>
                                </div>
                                <Stars rating={rv.rating} size="h-3.5 w-3.5" />
                              </div>
                              {rv.comment && <p className="mt-1 text-sm text-slate-600">{rv.comment}</p>}
                              <p className="mt-1 text-[11px] text-slate-400">{fmtDate((rv.created_at || '').slice(0, 10))}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}

      <div className="mt-8">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-slate-900"><Star className="h-5 w-5 fill-amber-400 text-amber-400" /> Rate your doctors</h2>
        <p className="mb-4 text-sm text-slate-500">Only patients with a completed visit can review, so ratings stay trustworthy.</p>
        {!eligible ? (
          <div className="card flex items-center gap-2 p-5 text-sm text-slate-500"><Spinner className="h-4 w-4" /> Loading your visits…</div>
        ) : eligible.length === 0 ? (
          <div className="card flex items-start gap-3 p-5 text-sm text-slate-600">
            <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
            <span>No completed appointments yet. After a visit is marked completed, you can rate that doctor here.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {eligible.map((a) => (
              <ReviewRow key={a.appointment_id} item={a} onDone={onReviewed} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewRow({ item, onDone }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const done = item.review_id != null;

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return toast.error('Pick a star rating first');
    setBusy(true);
    try {
      await api.post('/reviews', { doctor_id: item.doctor_id, appointment_id: item.appointment_id, rating, comment: comment.trim() || null });
      toast.success('Thanks! Your verified review is published.');
      setOpen(false);
      onDone();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={item.doctor_name} className="h-10 w-10 text-sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">Dr. {item.doctor_name} <span className="font-normal text-slate-500">· {item.specialization}</span></p>
          <p className="text-xs text-slate-500">{item.hospital_name} · visit on {fmtDate(item.date)}</p>
        </div>
        {done ? (
          <div className="text-right">
            <Stars rating={item.rating} />
            <p className="text-xs text-slate-500">You rated {item.rating}/5</p>
          </div>
        ) : (
          <button className="btn-secondary btn-sm" onClick={() => setOpen((v) => !v)}>{open ? 'Close' : 'Rate this visit'}</button>
        )}
      </div>
      {done && item.comment && <p className="mt-2 border-t border-slate-100 pt-2 text-sm text-slate-600">“{item.comment}”</p>}
      {open && !done && (
        <form onSubmit={submit} className="mt-3 space-y-3 border-t border-slate-100 pt-3">
          <StarPicker value={rating} onChange={setRating} />
          <textarea
            className="input min-h-20"
            maxLength={600}
            placeholder="How was the consultation? (optional)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary btn-sm" disabled={busy}>{busy ? 'Publishing…' : 'Publish review'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
