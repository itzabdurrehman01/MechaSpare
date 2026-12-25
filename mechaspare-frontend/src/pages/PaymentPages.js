// src/pages/PaymentPages.js
// After an online payment, and the development-only test payment page.

import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, FlaskConical } from 'lucide-react';
import { paymentService } from '../services/paymentService';
import Button from '../components/UI/Button';
import './PaymentPages.scss';
import { useT } from '../i18n';

const PROVIDER_NAMES = { jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'card', sandbox: 'test payment' };
const backTo = (p) => (p?.kind === 'service' ? `/track/${p.ref}` : '/history?tab=orders');
const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;

export const PaymentResultPage = () => {
  const t = useT();
  const { id } = useParams();
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [gaveUp, setGaveUp] = useState(false);

  // The provider's answer can land a moment after the redirect, so check a few times.
  useEffect(() => {
    if (!/^[a-f\d]{24}$/i.test(id)) { setError('We couldn’t find this payment.'); return undefined; }
    let alive = true;
    let tries = 0;
    const load = () => paymentService.status(id).then((p) => {
      if (!alive) return;
      setPayment(p);
      if (['initiated', 'pending'].includes(p.status)) {
        if (tries++ < 10) setTimeout(load, 2000);
        else setGaveUp(true);
      }
    }).catch((e) => alive && setError(e.message));
    load();
    return () => { alive = false; };
  }, [id]);

  if (error) {
    return (
      <div className="pay-result is-failed">
        <XCircle size={48} />
        <h1>{t('Payment not found')}</h1>
        <p>{t(error)}</p>
        <Link to="/history">{t('See your services and orders')}</Link>
      </div>
    );
  }
  if (payment && gaveUp && ['initiated', 'pending'].includes(payment.status)) {
    return (
      <div className="pay-result">
        <Loader2 size={48} />
        <h1>{t('Waiting for confirmation')}</h1>
        <p>{t(payment.failureReason || 'The payment provider hasn’t confirmed this payment yet.')} {t(payment.kind === 'service' ? 'We’ll update your job as soon as it does. Reference {reference}.' : 'We’ll update your order as soon as it does. Reference {reference}.', { reference: payment.reference })}</p>
        <div className="pay-result__actions"><Link className="pay-result__primary" to={backTo(payment)}>{payment.kind === 'service' ? t('Back to your job') : t('See your orders')}</Link></div>
      </div>
    );
  }
  if (!payment || ['initiated', 'pending'].includes(payment.status)) {
    return (
      <div className="pay-result">
        <Loader2 size={48} className="spin" />
        <h1>{t('Checking your payment…')}</h1>
        <p>{t('This usually takes a few seconds.')}</p>
      </div>
    );
  }
  const paid = payment.status === 'paid';
  return (
    <div className={`pay-result ${paid ? 'is-paid' : 'is-failed'}`}>
      {paid ? <CheckCircle2 size={48} /> : <XCircle size={48} />}
      <h1>{paid ? t('{amount} paid', { amount: pkr(payment.amount) }) : payment.status === 'cancelled' ? t('Payment cancelled') : t('Payment didn’t go through')}</h1>
      <p>
        {paid
          ? t('Paid by {x}. Reference {reference}.', { x: PROVIDER_NAMES[payment.provider] || payment.provider, reference: payment.reference })
          : payment.failureReason || t('No money was taken. You can try again or pick another way to pay.')}
      </p>
      <div className="pay-result__actions">
        <Link className="pay-result__primary" to={backTo(payment)}>{payment.kind === 'service' ? (paid ? t('Back to your job') : t('Try again')) : t('See your orders')}</Link>
      </div>
    </div>
  );
};

export const TestPaymentPage = () => {
  const t = useT();
  const { id } = useParams();
  const navigate = useNavigate();
  const [payment, setPayment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    paymentService.status(id).then(setPayment).catch((e) => setError(e.message));
  }, [id]);

  const finish = async (outcome) => {
    setBusy(true);
    try {
      await paymentService.completeTest(id, outcome);
      navigate(`/payment/result/${id}`, { replace: true });
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="pay-test">
      <div className="pay-test__badge"><FlaskConical size={16} />{' '}{t('Test payment: no real money')}</div>
      <h1>{payment ? pkr(payment.amount) : '…'}</h1>
      <p>{t('This page stands in for JazzCash, Easypaisa or a card page while you test MechaSpare. It only exists on development servers.')}</p>
      {error && <p className="pay-test__error" role="alert">{t(error)}</p>}
      <div className="pay-test__actions">
        <Button variant="primary" size="large" onClick={() => finish('paid')} disabled={!payment || busy || payment.status !== 'pending'}>{t('Pay {x}', { x: payment ? pkr(payment.amount) : '' })}</Button>
        <Button variant="secondary" size="large" onClick={() => finish('failed')} disabled={!payment || busy || payment.status !== 'pending'}>{t('Decline')}</Button>
      </div>
      {payment && payment.status !== 'pending' && <p>{t('This payment is already {status}.', { status: payment.status })}{' '}<Link to={`/payment/result/${id}`}>{t('See the result')}</Link></p>}
    </div>
  );
};
