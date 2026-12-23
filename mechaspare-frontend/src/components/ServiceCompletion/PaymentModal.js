// src/components/ServiceCompletion/PaymentModal.js
import React, { useEffect, useState } from 'react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import { Banknote, Smartphone, ShieldCheck, CreditCard, Wallet, FlaskConical } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import './PaymentModal.scss';

const ONLINE_ICONS = { jazzcash: Wallet, easypaisa: Wallet, card: CreditCard, sandbox: FlaskConical };
const ONLINE_NOTES = {
  jazzcash: 'Pay from your JazzCash wallet or card.',
  easypaisa: 'Pay from your Easypaisa account.',
  card: 'Visa or Mastercard, debit or credit.',
  sandbox: 'Development only: no real money moves.',
};

const OFFLINE = [
  { id: 'cash', title: 'I paid cash', description: 'You handed the mechanic cash.', icon: Banknote },
  { id: 'transfer', title: 'I sent a transfer', description: 'You already sent it by JazzCash, Easypaisa or bank transfer.', icon: Smartphone }
];

const PaymentModal = ({ isOpen, onClose, onSuccess, amount, serviceRequestId }) => {
  const [online, setOnline] = useState([]);
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const total = Number(amount) || 0;
  const isOnline = online.some((m) => m.id === method);

  useEffect(() => {
    if (!isOpen) return;
    paymentService.methods().then((m) => {
      setOnline(m);
      if (m.length) setMethod((cur) => (cur === 'cash' ? m[0].id : cur));
    });
  }, [isOpen]);

  const handleConfirm = async () => {
    setError('');
    if (method === 'transfer' && reference.trim().length < 4) {
      setError('Enter the transaction reference from your transfer receipt.');
      return;
    }
    setSubmitting(true);
    try {
      if (isOnline) {
        await paymentService.payOnline({ kind: 'service', ref: serviceRequestId, provider: method });
        return; // leaving for the payment page
      }
      // The server charges the agreed price; amount is sent only so a stale screen is caught.
      const payment = await paymentService.confirmPayment({
        serviceRequestId,
        method: method === 'transfer' ? 'online' : 'cash',
        amount: total,
        transactionId: method === 'transfer' ? reference.trim() : undefined
      });
      onSuccess?.(payment);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const option = ({ id, title, description, Icon }) => (
    <button
      key={id}
      type="button"
      role="radio"
      aria-checked={method === id}
      className={`payment-method ${method === id ? 'payment-method--active' : ''}`}
      onClick={() => setMethod(id)}
    >
      <Icon size={22} />
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>
    </button>
  );

  const label = isOnline
    ? `Pay PKR ${total.toLocaleString()} with ${online.find((m) => m.id === method)?.label.replace(/ \(.*\)$/, '')}`
    : `Confirm payment of PKR ${total.toLocaleString()}`;

  return (
    <Modal isOpen={isOpen} onClose={submitting ? undefined : onClose} title="Complete your payment">
      <div className="payment-modal">
        <div className="cost-summary">
          <p>Amount due</p>
          <h3>PKR {total.toLocaleString()}</h3>
        </div>

        {online.length > 0 && (
          <>
            <p className="form-label">Pay now</p>
            <div className="payment-methods" role="radiogroup" aria-label="Pay online">
              {online.map((m) => option({ id: m.id, title: m.label, description: ONLINE_NOTES[m.id] || '', Icon: ONLINE_ICONS[m.id] || CreditCard }))}
            </div>
          </>
        )}

        <p className="form-label">{online.length ? 'Or, already paid?' : 'How did you pay?'}</p>
        <div className="payment-methods" role="radiogroup" aria-label="Already paid">
          {OFFLINE.map((m) => option({ ...m, Icon: m.icon }))}
        </div>

        {method === 'transfer' && (
          <label className="payment-reference">
            <span className="form-label">Transaction reference</span>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. TID 01234567"
              maxLength={60}
            />
          </label>
        )}

        {error && <p className="payment-error" role="alert">{error}</p>}

        <div className="service-guarantee">
          <ShieldCheck size={20} />
          <span>{isOnline ? 'You’ll finish on a secure payment page, then come straight back here.' : 'Confirming records the payment against this job and releases it to the mechanic’s earnings.'}</span>
        </div>

        <Button fullWidth size="large" onClick={handleConfirm} loading={submitting} disabled={!serviceRequestId || total <= 0}>
          {label}
        </Button>
      </div>
    </Modal>
  );
};

export default PaymentModal;
