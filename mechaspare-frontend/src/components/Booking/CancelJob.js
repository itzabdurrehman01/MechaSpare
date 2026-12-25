// src/components/Booking/CancelJob.js
// Cancelling asks why, and says when it counts as a late cancellation.
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '../UI/Modal';
import { useT } from '../../i18n';
import { cancelQuestion } from './JobRules';

const REASONS = {
  customer: ['The mechanic is taking too long', 'The mechanic asked me to cancel', 'The mechanic wants more money', 'My car works again', 'I found help somewhere else', 'Something else'],
  mechanic: ['I can’t reach the customer', 'The customer asked me to cancel', 'My vehicle broke down', 'I don’t have the right tools or parts', 'It’s too far or not safe', 'Something else'],
};

const CancelJob = ({ job, name, mechanic = false, open, onClose, onCancel }) => {
  const t = useT();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await onCancel(reason); } finally { setBusy(false); }
  };
  return (
    <Modal isOpen={open} onClose={onClose} title={t('Why are you cancelling?')}>
      <form className="cancel-job" onSubmit={submit}>
        <p>{cancelQuestion(t, job, { name, mechanic })}</p>
        <fieldset aria-label={t('Why are you cancelling?')}>
          {REASONS[mechanic ? 'mechanic' : 'customer'].map((r) => (
            <label key={r}><input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} /> <span>{t(r)}</span></label>
          ))}
        </fieldset>
        <div className="cancel-job__buttons">
          <button type="button" className="cancel-job__keep" onClick={onClose}>{t('Keep the job')}</button>
          <button type="submit" className="cancel-job__go" disabled={!reason || busy}>{busy ? <Loader2 className="spin" size={18} /> : t('Yes, cancel')}</button>
        </div>
      </form>
    </Modal>
  );
};

export default CancelJob;
