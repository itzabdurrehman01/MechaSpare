// src/components/Booking/CounterOffer.js
// Under a mechanic's offer: the customer answers with a lower price of their own.
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { bookingService, pkr } from '../../services/bookingService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';

/** Prices between the customer's offer and the mechanic's, lowest first. */
export const between = (low, high) => {
  const round = (n) => Math.round(n / 50) * 50;
  return [...new Set([low, round(low + (high - low) / 3), round(low + ((high - low) * 2) / 3)])].filter((n) => n >= low && n < high);
};

const CounterOffer = ({ job, offer, onSent }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const name = offer.mechanic.name.split(' ')[0];

  const send = async (amount) => {
    setBusy(true);
    try {
      const { secondsLeft } = await bookingService.counterOffer(job._id, offer._id, amount);
      setOpen(false);
      setCustom('');
      onSent(amount, secondsLeft);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="counter">
        {offer.counter && <p role="status">{t('You offered {name} {price}. Waiting for the answer.', { name, price: pkr(offer.counter) })}</p>}
        <button type="button" className="counter__open" onClick={() => setOpen(true)}>{offer.counter ? t('Change your price') : t('Offer {name} another price', { name })}</button>
      </div>
    );
  }
  return (
    <form className="counter" onSubmit={(e) => { e.preventDefault(); if (Number(custom) >= 100) send(Number(custom)); }}>
      <p>{t('What will you pay {name}?', { name })}</p>
      <div className="counter__row">
        {between(job.pricing.customerOffer, offer.price).map((n) => <button key={n} type="button" disabled={busy} onClick={() => send(n)}>{pkr(n)}</button>)}
      </div>
      <div className="counter__row">
        <input inputMode="numeric" placeholder={t('Your price')} aria-label={t('Your price for {name}', { name })} value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))} />
        <button type="submit" disabled={busy || Number(custom) < 100}>{busy ? <Loader2 className="spin" size={16} /> : t('Send')}</button>
        <button type="button" onClick={() => setOpen(false)}>{t('Close')}</button>
      </div>
    </form>
  );
};

export default CounterOffer;
