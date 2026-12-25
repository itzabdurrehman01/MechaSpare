// src/components/Booking/JobRules.js
// What happens when a job doesn't go to plan: the start code, extra costs found
// during the job, the repair guarantee and the pause after late cancellations.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, KeyRound, Loader2, PauseCircle, ReceiptText, ShieldCheck, UserX, X } from 'lucide-react';
import PhotoPicker from './PhotoPicker';
import { bookingService, pkr } from '../../services/bookingService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { usePrices } from '../../stores/siteStore';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import './JobRules.scss';

const dayTime = (d) => new Date(d).toLocaleString('en-PK', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const dayOnly = (d) => new Date(d).toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long' });

/** The question before cancelling, with what it leads to. */
export const cancelQuestion = (t, job, { name, mechanic = false } = {}) => {
  const c = job.cancelling;
  const ask = mechanic ? t('Cancel this job? The customer will be told and can book someone else.') : t('Cancel this job? {name} will be told straight away.', { name });
  const fee = c?.fee > 0 && (mechanic ? '' : job.status === 'arrived' ? t('{name} is already there, so the visit costs {price}. It’s added to your next bill.', { name, price: pkr(c.fee) }) : t('{name} is already driving to you, so the trip costs {price}. It’s added to your next bill.', { name, price: pkr(c.fee) }));
  if (!c?.late) return fee ? `${ask}\n\n${fee}` : ask;
  const after = mechanic ? t('This is a late cancellation: number {n} of {limit} in 30 days. At {limit} you can’t take jobs for a day.', { n: c.count + 1, limit: c.limit })
    : t('This is a late cancellation: number {n} of {limit} in 30 days. At {limit} you can’t book for a day.', { n: c.count + 1, limit: c.limit });
  return [ask, fee, after].filter(Boolean).join('\n\n');
};

/** Customer: the code that lets the mechanic start. */
export const StartCode = ({ code, name, arrived, workshop }) => {
  const t = useT();
  if (!code) return null;
  return (
    <section className={`rule start-code ${arrived ? 'is-now' : ''}`}>
      <KeyRound size={20} aria-hidden="true" />
      <div>
        <h2>{t('Start code')}</h2>
        <p>{arrived ? t('Check it’s {name}, then read them this code so they can start.', { name }) : workshop ? t('Give this to {name} when you’re at their workshop.', { name }) : t('Give this to {name} only when they’re at your car.', { name })}</p>
      </div>
      <strong aria-label={code.split('').join(' ')} dir="ltr">{code}</strong>
    </section>
  );
};

const ANSWERS = { approved: 'You approved this', declined: 'You said no', pending: 'Waiting for your answer' };
const ANSWERS_MECHANIC = { approved: 'Approved', declined: 'The customer said no', pending: 'Waiting for the customer' };

const ExtraList = ({ extras, mechanic, onTakeBack, busy }) => {
  const t = useT();
  return (
    <ul className="extras">
      {extras.map((e) => (
        <li key={e._id} className={`is-${e.status}`}>
          {e.photo && <a href={resolveAssetUrl(e.photo)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(e.photo)} alt={e.label} loading="lazy" /></a>}
          <span><strong>{t(e.label)}</strong><small>{e.kind === 'part' ? `${t('Part')}. ` : e.kind === 'labour' ? `${t('Labour')}. ` : ''}{t((mechanic ? ANSWERS_MECHANIC : ANSWERS)[e.status])}</small></span>
          <b>{pkr(e.amount)}</b>
          {onTakeBack && e.status === 'pending' && <button type="button" disabled={busy} onClick={() => onTakeBack(e)}>{t('Take back')}</button>}
        </li>
      ))}
    </ul>
  );
};

/** Customer: approve or refuse a cost found during the job. */
export const ExtraCosts = ({ job, name, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [busy, setBusy] = useState('');
  const extras = job.extras || [];
  if (!extras.length) return null;
  const waiting = extras.find((e) => e.status === 'pending');
  const settled = extras.filter((e) => e.status !== 'pending');
  const answer = async (approve) => {
    setBusy(approve ? 'yes' : 'no');
    try {
      await bookingService.answerExtra(job._id, waiting._id, approve);
      showToast(approve ? t('Approved. The new total is {price}.', { price: pkr(job.pricing.finalPrice + waiting.amount) }) : t('{name} has been told not to do this work.', { name }), 'success');
    } catch (e) { showToast(e.message, 'error'); }
    await onDone();
    setBusy('');
  };
  return (
    <section className={`rule rule--stack ${waiting ? 'is-now' : ''}`} aria-live="polite">
      <h2><ReceiptText size={19} aria-hidden="true" /> {waiting ? t('{name} asks for an extra cost', { name }) : t('Extra costs')}</h2>
      {waiting && (
        <>
          <ExtraList extras={[waiting]} />
          <p>{t('The total would go from {from} to {to}. Nothing is added unless you approve it.', { from: pkr(job.pricing.finalPrice), to: pkr(job.pricing.finalPrice + waiting.amount) })}</p>
          <div className="rule__actions">
            <button type="button" className="rule__yes" disabled={!!busy} onClick={() => answer(true)}>{busy === 'yes' ? <Loader2 className="spin" size={18} /> : <Check size={18} />} {t('Approve {price}', { price: pkr(waiting.amount) })}</button>
            <button type="button" className="rule__no" disabled={!!busy} onClick={() => answer(false)}>{busy === 'no' ? <Loader2 className="spin" size={18} /> : <X size={18} />} {t('Say no')}</button>
          </div>
        </>
      )}
      {settled.length > 0 && <ExtraList extras={settled} />}
    </section>
  );
};

/** Mechanic: ask for a cost found during the job. */
export const AskExtra = ({ job, name, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const NEW = { kind: 'part', label: '', amount: '', photo: [] };
  const [form, setForm] = useState(NEW);
  const [busy, setBusy] = useState(false);
  const extras = job.extras || [];
  const waiting = extras.some((e) => e.status === 'pending');
  const refused = extras.at(-1)?.status === 'declined';
  const visitFee = usePrices()?.visitFee;
  const run = async (fn, message) => {
    setBusy(true);
    try { await fn(); showToast(message, 'success'); await onDone(); return true; } catch (e) { showToast(e.message, 'error'); await onDone(); return false; } finally { setBusy(false); }
  };
  const send = async (e) => {
    e.preventDefault();
    if (await run(() => bookingService.askExtra(job._id, { kind: form.kind, label: form.label.trim(), amount: Number(form.amount), photo: form.photo[0] }), `Sent to ${name}. Wait for their answer before doing this work.`)) {
      setOpen(false);
      setForm(NEW);
    }
  };
  return (
    <section className="rule rule--stack">
      <h2><ReceiptText size={19} aria-hidden="true" />{' '}{t('Extra costs')}</h2>
      {extras.length > 0 && <ExtraList mechanic extras={extras} busy={busy} onTakeBack={(e) => run(() => bookingService.takeBackExtra(job._id, e._id), 'Taken back')} />}
      {!open && !waiting && (
        <>
          <p>{t('Need a part, or found another fault? {name} has to approve the cost before it’s added.', { name })}</p>
          <button type="button" className="rule__no" onClick={() => setOpen(true)}>{t('Ask for an extra cost')}</button>
        </>
      )}
      {!open && refused && !job.guaranteeOf && (
        <>
          <p>{visitFee ? t('Can’t fix it without that? End the job here and {name} pays {price} for the visit.', { name, price: pkr(visitFee) }) : t('Can’t fix it without that? End the job here and {name} pays for the visit.', { name })}</p>
          <button type="button" className="rule__link" disabled={busy} onClick={() => window.confirm(t('End this job? The customer only pays for the visit.')) && run(() => bookingService.visitOnly(job._id), 'Job closed. The customer pays for the visit.')}>{t('End the job with the visit fee')}</button>
        </>
      )}
      {open && !waiting && (
        <form onSubmit={send} className="rule__form">
          <fieldset>
            <legend>{t('Is it a part or labour?')}</legend>
            <label><input type="radio" name="kind" checked={form.kind === 'part'} onChange={() => setForm({ ...form, kind: 'part' })} /> <span>{t('A part')}</span></label>
            <label><input type="radio" name="kind" checked={form.kind === 'labour'} onChange={() => setForm({ ...form, kind: 'labour' })} /> <span>{t('Labour')}</span></label>
          </fieldset>
          <label><span>{t('What is it for?')}</span><input value={form.label} minLength={3} maxLength={100} required placeholder={t('New front brake pads')} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
          <label><span>{t('Cost in PKR')}</span><input inputMode="numeric" value={form.amount} required placeholder="1500" onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></label>
          <div className="extra-photo"><span>{t('Photo of the part or fault')}</span><PhotoPicker kind="job-photo" alt={t('Extra cost')} addLabel={t('Add photo')} value={form.photo} max={1} onChange={(photo) => setForm({ ...form, photo })} /></div>
          <div className="rule__actions">
            <button type="submit" className="rule__yes" disabled={busy || form.label.trim().length < 3 || Number(form.amount) < 50 || !form.photo.length}>{busy ? <Loader2 className="spin" size={18} /> : null}{' '}{t('Send to {name}', { name })}</button>
            <button type="button" className="rule__no" onClick={() => setOpen(false)}>{t('Close')}</button>
          </div>
        </form>
      )}
    </section>
  );
};

/** Customer: ask for a free repair if the same problem is back. */
export const Guarantee = ({ job, name, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState('');
  const [where, setWhere] = useState('same');
  const [busy, setBusy] = useState(false);
  const { until, claim } = job.guarantee || {};
  if (!until || job.payment?.status !== 'paid') return null;
  const ended = new Date(until) < new Date();
  if (ended && !claim?.status) return null;

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      let location;
      if (where === 'here') {
        const pos = await new Promise((ok, no) => { if (!navigator.geolocation) no(); else navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 10000 }); })
          .catch(() => { throw new Error(t('Couldn’t get your location. Allow location access, or choose the same place.')); });
        const coordinates = [pos.coords.latitude, pos.coords.longitude];
        const place = await bookingService.reverse(...coordinates).catch(() => ({}));
        location = { coordinates, address: (place.address || '').slice(0, 200) };
      }
      await bookingService.askGuarantee(job._id, { details: details.trim(), location });
      setOpen(false);
      showToast(t('Sent to {name}. They have 48 hours to answer.', { name }), 'success');
      await onDone();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusy(false); }
  };

  const state = {
    open: t('You asked {name} for a free repair. If they don’t answer within 48 hours, our team steps in.', { name }),
    visiting: t('{name} is coming back for the free repair.', { name }),
    done: t('The free repair is done.'),
    with_admin: t('Our team is looking into your free repair and will tell you what happens next.'),
  }[claim?.status];
  return (
    <section className="rule rule--stack">
      <h2><ShieldCheck size={19} aria-hidden="true" /> {t('Repair guarantee')}</h2>
      {state ? <p>{state} {claim.status === 'visiting' && claim.visit && <Link to={`/track/${claim.visit}`}>{t('Follow the visit')}</Link>}</p> : (
        <>
          <p>{t('If the same problem comes back before {day}, {name} fixes it again for free.', { day: dayOnly(until), name })}</p>
          {!open ? <button type="button" className="rule__no" onClick={() => setOpen(true)}>{t('The problem is back')}</button> : (
            <form onSubmit={send} className="rule__form">
              <label><span>{t('What is happening now?')}</span><textarea rows={3} minLength={10} maxLength={400} required value={details} onChange={(e) => setDetails(e.target.value)} /></label>
              <fieldset>
                <legend>{t('Where is the car?')}</legend>
                <label><input type="radio" name="where" checked={where === 'same'} onChange={() => setWhere('same')} /> <span>{t('The same place as before')}</span></label>
                <label><input type="radio" name="where" checked={where === 'here'} onChange={() => setWhere('here')} /> <span>{t('Where I am now')}</span></label>
              </fieldset>
              <div className="rule__actions">
                <button type="submit" className="rule__yes" disabled={busy || details.trim().length < 10}>{busy ? <Loader2 className="spin" size={18} /> : null} {t('Ask for a free repair')}</button>
                <button type="button" className="rule__no" onClick={() => setOpen(false)}>{t('Close')}</button>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
};

/** Mechanic: waited at the car and nobody is there. */
export const NobodyHere = ({ job, name, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { const { message } = await bookingService.reportFake(job._id, note.trim()); showToast(message, 'success'); await onDone(); } catch (err) { showToast(err.message, 'error'); setBusy(false); }
  };
  if (!open) return <button type="button" className="rule__link" onClick={() => setOpen(true)}>{t('Nobody is at the car')}</button>;
  return (
    <section className="rule rule--stack">
      <h2><UserX size={19} aria-hidden="true" /> {t('Nobody is at the car')}</h2>
      <p>{t('Call or message {name} first, and wait 5 minutes at the pin. Reporting cancels the job without counting against you, and our team checks it.', { name })}</p>
      <form onSubmit={send} className="rule__form">
        <label><span>{t('What happened? (optional)')}</span><input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
        <div className="rule__actions"><button type="submit" className="rule__yes" disabled={busy}>{t('Report and cancel the job')}</button><button type="button" className="rule__no" onClick={() => setOpen(false)}>{t('Close')}</button></div>
      </form>
    </section>
  );
};

/** Mechanic: free repairs waiting for them. */
export const FreeRepairs = ({ busyWithJob }) => {
  const t = useT();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const [refusing, setRefusing] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => bookingService.guarantees().then(setList).catch(() => {}), []);
  useEffect(() => { load(); const timer = setInterval(load, 60_000); return () => clearInterval(timer); }, [load]);
  if (!list.length) return null;
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); load(); } };
  return (
    <section className="rule rule--stack free-repairs">
      <h2><ShieldCheck size={19} aria-hidden="true" /> {list.length === 1 ? t('A free repair is waiting for you') : t('{length} free repairs are waiting for you', { length: list.length })}</h2>
      <ul>
        {list.map((j) => (
          <li key={j._id}>
            <strong>{j.issue}</strong>
            <p>{j.vehicle.make} {j.vehicle.model} {j.vehicle.year}, {j.customer?.name || t('Customer')}. {j.guarantee.claim.location?.address}</p>
            <p>“{j.guarantee.claim.details}”</p>
            <p>{t('You fixed this on {completionTime}, so it’s covered by the repair guarantee. Answer before {dayTime}.', { completionTime: dayOnly(j.completionTime), dayTime: dayTime(new Date(j.guarantee.claim.askedAt).getTime() + 48 * 3600_000) })}</p>
            {refusing === j._id ? (
              <form className="rule__form" onSubmit={(e) => { e.preventDefault(); run(async () => { await bookingService.refuseGuarantee(j._id, reason.trim()); setRefusing(null); setReason(''); showToast('Our team will decide what happens next', 'info'); }); }}>
                <label><span>{t('Why can’t you do it?')}</span><input value={reason} minLength={5} maxLength={300} required onChange={(e) => setReason(e.target.value)} /></label>
                <div className="rule__actions"><button type="submit" className="rule__yes" disabled={busy || reason.trim().length < 5}>{t('Send to the team')}</button><button type="button" className="rule__no" onClick={() => setRefusing(null)}>{t('Back')}</button></div>
              </form>
            ) : (
              <div className="rule__actions">
                <button type="button" className="rule__yes" disabled={busy || busyWithJob} onClick={() => run(async () => { const job = await bookingService.startGuarantee(j._id); navigate(`/mechanic/job/${job._id}`); })}>{t('Go there now')}</button>
                <button type="button" className="rule__no" disabled={busy} onClick={() => setRefusing(j._id)}>{t('I can’t do it')}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {busyWithJob && <p>{t('Finish your current job first, then you can go.')}</p>}
    </section>
  );
};

/** Shown while late cancellations keep someone from booking or taking jobs. */
export const PauseNotice = ({ mechanic = false, onPause }) => {
  const t = useT();
  const [until, setUntil] = useState(null);
  const [reason, setReason] = useState('');
  useEffect(() => { bookingService.pause().then((d) => { setUntil(d.until); setReason(d.reason); if (onPause) onPause(d.until); }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!until) return null;
  const held = ['review', 'rating'].includes(reason); // until an admin has looked
  return (
    <section className="rule is-paused" role="status">
      <PauseCircle size={20} aria-hidden="true" />
      <div>
        <h2>{held ? t('Your account is on hold') : mechanic ? t('You can’t take jobs until {time}', { time: dayTime(until) }) : t('You can’t book until {time}', { time: dayTime(until) })}</h2>
        <p>{reason === 'review' ? t('Our team is looking into a safety report about one of your jobs. We’ll contact you.') : reason === 'rating' ? t('Your rating is too low, so our team is looking at your account. We’ll contact you.') : reason === 'fake' ? t('Mechanics reported that nobody was at the car.') : t('This follows several late cancellations.')} <Link to={mechanic ? '/mechanic/support' : '/support'}>{t('Contact us if it’s a mistake')}</Link></p>
      </div>
    </section>
  );
};
