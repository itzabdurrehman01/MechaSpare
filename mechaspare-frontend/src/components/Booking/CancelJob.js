// src/components/Booking/CancelJob.js
// Cancelling asks why, and says when it counts as a late cancellation or costs something.
// A wrong place or problem can be changed instead, without losing the request.
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '../UI/Modal';
import { useT } from '../../i18n';
import { cancelQuestion } from './JobRules';
import './RequestExtras.scss';

const WRONG = ['I entered the wrong place', 'I chose the wrong problem'];
const REASONS = {
  waiting: ['It’s taking too long', 'The offers are too high', ...WRONG, 'My car works again', 'I found help somewhere else', 'Something else'],
  customer: ['The mechanic is taking too long', 'The mechanic asked me to cancel', 'The mechanic wants more money', ...WRONG, 'My car works again', 'I found help somewhere else', 'Something else'],
  mechanic: ['I can’t reach the customer', 'The customer asked me to cancel', 'My vehicle broke down', 'I don’t have the right tools or parts', 'It’s too far or not safe', 'Something else'],
};

const CancelJob = ({ job, name, mechanic = false, open, onClose, onCancel, onEdit }) => {
  const t = useT();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const waiting = job.status === 'pending';
  const fixable = onEdit && WRONG.includes(reason);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onCancel(reason); } finally { setBusy(false); }
  };
  return (
    <Modal isOpen={open} onClose={onClose} title={t('Why are you cancelling?')}>
      <form className="cancel-job" onSubmit={submit}>
        <p>{waiting ? t('Cancel this request? Mechanics will stop seeing it.') : cancelQuestion(t, job, { name, mechanic })}</p>
        <fieldset aria-label={t('Why are you cancelling?')}>
          {REASONS[mechanic ? 'mechanic' : waiting ? 'waiting' : 'customer'].map((r) => (
            <label key={r}><input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} /> <span>{t(r)}</span></label>
          ))}
        </fieldset>
        {fixable && (
          <div className="cancel-job__edit" role="status">
            <p>{t('You don’t need to cancel. Change it and keep your request.')}</p>
            <button type="button" onClick={() => { onClose(); onEdit(); }}>{t('Change it instead')}</button>
          </div>
        )}
        <div className="cancel-job__buttons">
          <button type="button" className="cancel-job__keep" onClick={onClose}>{waiting ? t('Keep the request') : t('Keep the job')}</button>
          <button type="submit" className="cancel-job__go" disabled={!reason || busy}>{busy ? <Loader2 className="spin" size={18} /> : t('Yes, cancel')}</button>
        </div>
      </form>
    </Modal>
  );
};

export default CancelJob;
