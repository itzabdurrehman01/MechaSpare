// src/components/UI/TransferPanel.js
// Shown on an order that's paid by transfer: where to send the money, and a
// place to enter the transaction ID once it's sent.
import React, { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { orderService } from '../../services/orderService';
import { useToast } from '../../contexts/ToastContext';
import './TransferPanel.scss';
import { useT } from '../../i18n';

const TransferPanel = ({ order, onChange }) => {
  const t = useT();
  const { showToast } = useToast();
  const [accounts, setAccounts] = useState(null);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const sent = Boolean(order.transfer?.sentAt);
  useEffect(() => {
    if (!sent) orderService.transferAccounts().then(setAccounts).catch(() => setAccounts([]));
  }, [sent]);

  if (sent) return <p className="transfer transfer--sent">{t('Thanks. We’re checking that your transfer (ID {reference}) arrived, and we’ll tell you as soon as it’s confirmed.', { reference: order.transfer.reference })}</p>;

  const copy = async (number) => {
    try { await navigator.clipboard.writeText(number.replace(/\s/g, '')); showToast('Account number copied', 'success'); } catch { showToast('Press and hold the number to copy it', 'error'); }
  };
  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { onChange(await orderService.sendTransfer(order._id, reference.trim())); } catch (err) { showToast(err.message, 'error'); setBusy(false); }
  };

  return (
    <div className="transfer">
      <p><strong>{t(accounts?.length > 1 ? 'Send {price} to any of these accounts.' : 'Send {price} to this account.', { price: `PKR ${order.total.toLocaleString('en-PK')}` })}</strong> {t('Then enter the transaction ID from your receipt.')}</p>
      {accounts?.length === 0 ? <p>{t('Our account details couldn’t be loaded. Refresh the page, or message us from the Help centre.')}</p> : (
        <ul>
          {(accounts || []).map((a) => (
            <li key={a.number}>
              <span><strong>{a.method}</strong><small>{a.title}</small><b dir="ltr">{a.number}</b></span>
              <button type="button" onClick={() => copy(a.number)} aria-label={t('Copy the {method} account number', { method: a.method })}><Copy size={17} />{' '}{t('Copy')}</button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={send}>
        <label>{t('Transaction ID')}<input value={reference} onChange={(e) => setReference(e.target.value)} minLength={4} maxLength={60} required autoComplete="off" /></label>
        <button type="submit" disabled={busy}>{busy ? t('Sending…') : t('I’ve sent it')}</button>
      </form>
      {order.transfer?.dueAt && <small>{t('We’re holding your parts until {x}.', { x: new Date(order.transfer.dueAt).toLocaleString('en-PK', { weekday: 'long', hour: 'numeric', minute: '2-digit' }) })}</small>}
    </div>
  );
};

export default TransferPanel;
