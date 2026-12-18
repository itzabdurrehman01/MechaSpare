// src/components/ServiceCompletion/PaymentModal.js
import React, { useState } from 'react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import { Banknote, Smartphone, ShieldCheck } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import './PaymentModal.scss';

const METHODS = [
  { id: 'cash', title: 'Cash', description: 'Pay the mechanic in cash now that the job is done.', icon: Banknote },
  { id: 'online', title: 'Bank / wallet transfer', description: 'JazzCash, Easypaisa or bank transfer to the mechanic.', icon: Smartphone }
];

const PaymentModal = ({ isOpen, onClose, onSuccess, amount, serviceRequestId }) => {
  const [method, setMethod] = useState('cash');
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const total = Number(amount) || 0;

  const handleConfirm = async () => {
    if (method === 'online' && reference.trim().length < 4) {
      setError('Enter the transaction reference from your transfer receipt.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      // The server charges the agreed price; amount is sent only so a stale screen is caught.
      const payment = await paymentService.confirmPayment({
        serviceRequestId,
        method,
        amount: total,
        transactionId: method === 'online' ? reference.trim() : undefined
      });
      onSuccess?.(payment);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={submitting ? undefined : onClose} title="Complete your payment">
      <div className="payment-modal">
        <div className="cost-summary">
          <p>Amount due</p>
          <h3>PKR {total.toLocaleString()}</h3>
        </div>

        <p className="form-label">How did you pay?</p>
        <div className="payment-methods" role="radiogroup" aria-label="Payment method">
          {METHODS.map(({ id, title, description, icon: Icon }) => (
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
          ))}
        </div>

        {method === 'online' && (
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
          <span>Confirming records the payment against this job and releases it to the mechanic's earnings.</span>
        </div>

        <Button fullWidth size="large" onClick={handleConfirm} loading={submitting} disabled={!serviceRequestId || total <= 0}>
          Confirm payment of PKR {total.toLocaleString()}
        </Button>
      </div>
    </Modal>
  );
};

export default PaymentModal;
