// src/components/UI/ReportProblem.js
// "Report a problem" with a finished job or an order.
import React, { useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import './ReportProblem.scss';
import { useT } from '../../i18n';

const REASONS = {
  service: [['not_fixed', 'The problem wasn’t fixed'], ['overcharged', 'I was charged more than agreed'], ['no_show', 'The mechanic didn’t come'], ['damage', 'Something was damaged'], ['behaviour', 'The mechanic behaved badly'], ['safety', 'I felt unsafe'], ['other', 'Something else']],
  mechanic: [['safety', 'I felt unsafe'], ['behaviour', 'The customer behaved badly'], ['overcharged', 'The customer didn’t pay what we agreed'], ['other', 'Something else']],
  order: [['not_delivered', 'It didn’t arrive'], ['wrong_part', 'Wrong or damaged part'], ['overcharged', 'I was charged wrongly'], ['other', 'Something else']],
};

const ReportProblem = ({ kind, refId, label = 'Report a problem', className = '' }) => {
  const t = useT();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[kind][0][0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/disputes', { kind: kind === 'mechanic' ? 'service' : kind, ref: refId, reason, details: details.trim() });
      setOpen(false);
      setDetails('');
      showToast('Thanks. Our team will look into it and reply here and by notification.', 'success');
    } catch (e) {
      setError(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || 'Could not send your report');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className={`report-link ${className}`} onClick={() => setOpen(true)}>{t(label)}</button>
      <Modal isOpen={open} onClose={busy ? undefined : () => setOpen(false)} title={t('Report a problem')}>
        <div className="report">
          <fieldset>
            <legend>{t('What went wrong?')}</legend>
            {REASONS[kind].map(([id, text]) => (
              <label key={id} className={reason === id ? 'is-on' : ''}>
                <input type="radio" name="reason" value={id} checked={reason === id} onChange={() => setReason(id)} /> {t(text)}
              </label>
            ))}
          </fieldset>
          {reason === 'safety' && <p role="status">{t('If you’re in danger, call 15 or 1122 now. Both accounts are put on hold until our team has looked at this, and we’ll contact you.')}</p>}
          <label className="report__details">
            <span>{t('Tell us what happened')}</span>
            <textarea rows={4} maxLength={2000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder={t('What happened, and what would put it right?')} />
          </label>
          {error && <p className="report__error" role="alert">{t(error)}</p>}
          <Button fullWidth onClick={send} loading={busy} disabled={details.trim().length < 10}>{t('Send report')}</Button>
        </div>
      </Modal>
    </>
  );
};

export default ReportProblem;
