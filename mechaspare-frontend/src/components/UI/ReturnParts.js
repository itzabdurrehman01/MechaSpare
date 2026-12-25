// src/components/UI/ReturnParts.js
// Send parts back: the button and form on a delivered order, and how each return is going.
import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';
import PhotoPicker from '../Booking/PhotoPicker';
import { orderService } from '../../services/orderService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import './ReportProblem.scss';
import './ReturnParts.scss';

const REASONS = [['doesnt_fit', 'It doesn’t fit my car'], ['wrong_part', 'You sent the wrong part'], ['damaged', 'It’s damaged or doesn’t work']];
const pkr = (n) => `PKR ${Math.round(n).toLocaleString('en-US')}`;
const day = (d) => new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' });

/** The "Return parts" button; opens the form. Shown only while something can be returned. */
export const ReturnButton = ({ order, className, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState({});
  const [reason, setReason] = useState('doesnt_fit');
  const [notInstalled, setNotInstalled] = useState(false);
  const [images, setImages] = useState([]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pressed, setPressed] = useState(false); // what's missing shows only after the first try
  if (!order.returnable) return null;

  const items = order.items.filter((i) => order.returnable[i.part] > 0);
  const chosen = Object.entries(picked).filter(([, n]) => n > 0);
  const start = () => { setPicked(items.length === 1 ? { [items[0].part]: 1 } : {}); setError(''); setPressed(false); setOpen(true); };
  const missing = !chosen.length ? 'Choose what you want to send back'
    : reason === 'doesnt_fit' && !notInstalled ? 'Confirm that the parts were not installed'
    : reason === 'damaged' && !images.length ? 'Add a photo that shows the damage' : '';

  const send = async () => {
    setError('');
    setPressed(true);
    if (missing) return;
    setBusy(true);
    try {
      await orderService.askReturn({ order: order._id, items: chosen.map(([part, quantity]) => ({ part, quantity })), reason, notInstalled, images, details: details.trim() });
      setOpen(false);
      showToast('Return sent. We’ll answer here and by notification.', 'success');
      onDone();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" className={className} onClick={start}><RotateCcw size={15} /> {t('Return parts')}</button>
      <Modal isOpen={open} onClose={busy ? undefined : () => setOpen(false)} title={t('Return parts')}>
        <div className="report">
          <p className="ret__until">{t('You can return parts from this order until {date}.', { date: day(order.returnUntil) })}</p>
          <fieldset>
            <legend>{t('What are you sending back?')}</legend>
            {items.map((i) => {
              const most = order.returnable[i.part];
              const n = picked[i.part] || 0;
              return (
                <div key={i.part} className={`ret__item ${n ? 'is-on' : ''}`}>
                  <label>
                    <input type="checkbox" checked={n > 0} onChange={(e) => setPicked({ ...picked, [i.part]: e.target.checked ? 1 : 0 })} />
                    <span>{i.name}<small>{pkr(i.price)}</small></span>
                  </label>
                  {n > 0 && most > 1 && (
                    <select aria-label={t('How many of {part}', { part: i.name })} value={n} onChange={(e) => setPicked({ ...picked, [i.part]: Number(e.target.value) })}>
                      {Array.from({ length: most }, (_, k) => <option key={k} value={k + 1}>{k + 1}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
          </fieldset>
          <fieldset>
            <legend>{t('Why?')}</legend>
            {REASONS.map(([id, text]) => (
              <label key={id} className={reason === id ? 'is-on' : ''}>
                <input type="radio" name={`return-${order._id}`} checked={reason === id} onChange={() => setReason(id)} /> {t(text)}
              </label>
            ))}
          </fieldset>
          {reason === 'doesnt_fit' && (
            <label className="ret__check"><input type="checkbox" checked={notInstalled} onChange={(e) => setNotInstalled(e.target.checked)} /> {t('The parts were not installed and are in the same condition')}</label>
          )}
          <div className="report__details">
            <span>{reason === 'damaged' ? t('Photos of the damage') : t('Photos (optional)')}</span>
            <PhotoPicker value={images} onChange={setImages} alt="Part" />
          </div>
          <label className="report__details">
            <span>{t('Anything we should know? (optional)')}</span>
            <textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          {(error || (pressed && missing)) && <p className="report__error" role="alert">{t(error || missing)}</p>}
          <Button fullWidth onClick={send} loading={busy}>{t('Send return')}</Button>
        </div>
      </Modal>
    </>
  );
};

const STATE = {
  requested: 'We’re checking your return. We’ll tell you here when it’s accepted.',
  approved: 'Return accepted. Send the parts back:',
  refused: 'Return not accepted:',
};

/** One line for each return on the order, newest first. Cancelled ones are left out. */
export const ReturnStatus = ({ order, onDone }) => {
  const t = useT();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const cancel = async (id) => {
    if (!window.confirm(t('Cancel this return and keep the parts?'))) return;
    setBusy(true);
    try { await orderService.cancelReturn(id); showToast('Return cancelled', 'success'); onDone(); } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (order.returns || []).filter((r) => r.status !== 'cancelled').map((r) => (
    <div key={r._id} className={`ret ret--${r.status}`}>
      <RotateCcw size={18} aria-hidden="true" />
      <div>
        <strong>{r.items.map((i) => `${i.quantity} × ${i.name}`).join(', ')}</strong>
        <p>{r.status === 'refunded'
          ? (r.refund.method === 'credit' ? t('Refunded {price} as MechaSpare credit.', { price: pkr(r.refund.amount) }) : t('Refunded {price} to the way you paid.', { price: pkr(r.refund.amount) }))
          : t(STATE[r.status])}</p>
        {(r.status === 'approved' ? r.instructions : r.note) && <blockquote dir="auto">{r.status === 'approved' ? r.instructions : r.note}</blockquote>}
        {r.open && <button type="button" className="report-link" disabled={busy} onClick={() => cancel(r._id)}>{t('Cancel return')}</button>}
      </div>
    </div>
  ));
};
