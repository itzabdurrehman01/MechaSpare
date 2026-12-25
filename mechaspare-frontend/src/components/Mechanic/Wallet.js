// src/components/Mechanic/Wallet.js
// The mechanic's balance with MechaSpare: every movement, and paying in when it's low.
import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Plus } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import { issueText } from '../../i18n/issue';
import Button from '../UI/Button';
import '../UI/TransferPanel.scss';

const pkr = (n) => `${n < 0 ? '-' : ''}PKR ${Math.abs(Math.round(n || 0)).toLocaleString('en-US')}`;
const date = (v) => new Date(v).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
const TYPE = {
  topup: 'You paid in', commission: 'MechaSpare’s fee on a cash job', fee_in: 'Customer’s cancellation fee for you', fee_out: 'Cancellation fee you collected for us',
  adjustment: 'Correction', online: 'Customer paid online', payout: 'Sent to your bank', payout_waiting: 'On its way to your bank',
};
const TOPUP = { requested: 'We’re checking that it arrived', received: 'Received', rejected: 'Not found' };

const Wallet = () => {
  const t = useT();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ amount: '', reference: '' });
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/wallet/mine').then((r) => setData(r.data)).catch(() => setData(false)), []);
  useEffect(() => { load(); }, [load]);
  if (!data) return data === false ? <div className="widget"><p role="alert">{t('Could not load your wallet')}</p><Button onClick={load}>{t('Try again')}</Button></div> : null;

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/wallet/topups', { amount: Number(form.amount), reference: form.reference.trim() });
      setOpen(false);
      setForm({ amount: '', reference: '' });
      showToast('Thanks. We’ll add it as soon as we see it arrive.', 'success');
      await load();
    } catch (err) { showToast(err.response?.data?.errors?.[0]?.msg || err.message, 'error'); } finally { setBusy(false); }
  };
  const copy = (number) => navigator.clipboard?.writeText(number.replace(/\s/g, '')).then(() => showToast('Account number copied', 'success')).catch(() => showToast('Press and hold the number to copy it', 'error'));
  const waiting = data.topups.find((x) => x.status === 'requested');
  const last = data.topups[0];

  return (
    <div className="widget wallet">
      <h3>{t('Your wallet')}</h3>
      <p className={`wallet__balance ${data.balance < 0 ? 'is-low' : ''}`} dir="ltr">{pkr(data.balance)}</p>
      {data.blocked && <p className="wallet__stop" role="alert">{t('Your balance is below {price}, so you can’t send offers. Pay in to start again.', { price: pkr(data.minimum) })}</p>}
      <p>{data.commissionPercent > 0 ? t('MechaSpare’s fee is {n}% of the work, never of the parts. For cash jobs it’s taken from this wallet.', { n: data.commissionPercent }) : t('MechaSpare takes no fee right now. You keep everything customers pay you.')}</p>
      {waiting ? <p role="status"><strong>{pkr(waiting.amount)}</strong>: {t(TOPUP.requested)}</p> : last?.status === 'rejected' && <p role="status"><strong>{pkr(last.amount)}</strong>: {t(TOPUP.rejected)}{last.note ? `. ${last.note}` : ''}</p>}
      {!waiting && !open && data.accounts.length > 0 && <Button onClick={() => setOpen(true)} leftIcon={<Plus size={17} />}>{t('Pay in')}</Button>}
      {open && (
        <div className="wallet__form transfer"><form onSubmit={send}>
          <p>{t('Send the money to one of these accounts, then tell us the transaction ID.')}</p>
          <ul>{data.accounts.map((a) => (
            <li key={a.number}>
              <span><strong>{a.method}</strong><small>{a.title}</small><b dir="ltr">{a.number}</b></span>
              <button type="button" onClick={() => copy(a.number)} aria-label={t('Copy the {method} account number', { method: a.method })}><Copy size={17} /> {t('Copy')}</button>
            </li>
          ))}</ul>
          <label>{t('Amount in PKR')}<input inputMode="numeric" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/\D/g, '').slice(0, 6) })} required /></label>
          <label>{t('Transaction ID')}<input value={form.reference} minLength={4} maxLength={60} onChange={(e) => setForm({ ...form, reference: e.target.value })} required autoComplete="off" /></label>
          <div className="wallet__buttons"><Button type="submit" loading={busy}>{t('I’ve sent it')}</Button><Button type="button" variant="secondary" onClick={() => setOpen(false)}>{t('Close')}</Button></div>
        </form></div>
      )}
      {data.entries.length === 0 ? <p className="no-data">{t('Nothing yet. Fees and payments show here.')}</p> : (
        <div className="transaction-list">
          {data.entries.map((e) => (
            <div key={e._id} className="transaction-item">
              <div className="transaction-details"><strong>{t(TYPE[e.type])}</strong><span>{date(e.at)}{e.about ? `${t(',')} ${issueText(t, e.about)}` : ''}{e.note ? `. ${e.note}` : ''}</span></div>
              <strong className={`transaction-amount ${e.amount > 0 ? 'credit' : ''}`} dir="ltr">{e.amount > 0 ? '+' : ''}{pkr(e.amount)}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Wallet;
