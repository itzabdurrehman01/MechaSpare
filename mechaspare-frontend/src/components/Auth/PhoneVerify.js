// src/components/Auth/PhoneVerify.js
// Confirm the signed-in person's phone number with a texted 6-digit code.

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, CheckCircle2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { phoneService } from '../../services/phoneService';
import Button from '../UI/Button';
import './PhoneVerify.scss';

const PhoneVerify = ({ title = 'Confirm your phone number', reason, onVerified, compact = false }) => {
  const { user, updateUser } = useAuth();
  const [sent, setSent] = useState(null); // { sentTo, devCode }
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (user?.phoneVerified) {
    return compact ? null : (
      <div className="phone-verify is-done" role="status">
        <CheckCircle2 size={20} />
        <p>Your phone number {user.phone} is confirmed.</p>
      </div>
    );
  }

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const data = await phoneService.sendCode();
      if (data.alreadyVerified) {
        updateUser({ phoneVerified: true });
        onVerified?.();
        return;
      }
      setSent(data);
      setWait(data.resendIn || 60);
      setTimeout(() => inputRef.current?.focus(), 50);
    } catch (e) {
      setError(e.message);
      if (e.retryAfter) setWait(e.retryAfter);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (!/^\d{6}$/.test(value)) { setError('Enter the 6-digit code from the text.'); return; }
    setBusy(true);
    setError('');
    try {
      await phoneService.verify(value);
      updateUser({ phoneVerified: true });
      onVerified?.();
    } catch (e) {
      setError(e.message);
      setCode('');
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const onChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError('');
    if (digits.length === 6) verify(digits); // pasted or autofilled
  };

  return (
    <section className={`phone-verify ${compact ? 'is-compact' : ''}`} aria-labelledby="phone-verify-title">
      <div className="phone-verify__head">
        <span className="phone-verify__icon"><Smartphone size={20} /></span>
        <div>
          <h3 id="phone-verify-title">{title}</h3>
          <p>{reason || 'We’ll text a 6-digit code to'} <strong>{user?.phone}</strong>{reason ? '' : '.'}</p>
        </div>
      </div>

      {!sent ? (
        <div className="phone-verify__row">
          <Button type="button" variant="primary" onClick={send} disabled={busy || wait > 0}>
            {busy ? 'Sending…' : wait > 0 ? `Try again in ${wait}s` : 'Text me a code'}
          </Button>
          <Link to="/settings" className="phone-verify__link">Wrong number? Change it</Link>
        </div>
      ) : (
        <form className="phone-verify__form" onSubmit={(e) => { e.preventDefault(); verify(); }}>
          <label htmlFor="phone-code">Code sent to {sent.sentTo}</label>
          <div className="phone-verify__row">
            <input
              id="phone-code"
              ref={inputRef}
              className="phone-verify__code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              value={code}
              onChange={onChange}
              aria-invalid={!!error}
              aria-describedby={error ? 'phone-code-error' : undefined}
            />
            <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Confirm'}</Button>
          </div>
          <button type="button" className="phone-verify__resend" onClick={send} disabled={busy || wait > 0}>
            {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
          </button>
          {sent.devCode && (
            <p className="phone-verify__dev">Development server: texts aren’t sent, so your code is <strong>{sent.devCode}</strong>.</p>
          )}
        </form>
      )}

      {error && <p id="phone-code-error" className="phone-verify__error" role="alert">{error}</p>}
    </section>
  );
};

export default PhoneVerify;
