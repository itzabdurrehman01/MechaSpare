// src/pages/mechanic/MechanicPayoutsPage.js
// Money customers paid online, which MechaSpare holds until the mechanic asks for it.
import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Landmark } from 'lucide-react';
import api from '../../services/apiService';
import { mechanicService } from '../../services/mechanicService';
import { useToast } from '../../contexts/ToastContext';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicPayoutsPage.scss';

const pkr = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
const date = (v) => new Date(v).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
const STATUS = { requested: 'Being paid', paid: 'Sent', rejected: 'Not sent' };
const NO_BANK = { bankName: '', accountTitle: '', accountNumber: '', branchCode: '' };

const MechanicPayoutsPage = () => {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [bank, setBank] = useState(NO_BANK);
  const [savedBank, setSavedBank] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => api.get('/payouts/mine').then((r) => { setData(r.data); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    mechanicService.getProfile().then((p) => {
      const b = p?.bankDetails;
      if (!b) return;
      setBank(Object.fromEntries(Object.keys(NO_BANK).map((k) => [k, b[k] || ''])));
      setSavedBank(!!b.accountNumber);
    }).catch(() => {});
  }, [load]);

  const saveBank = async (e) => {
    e.preventDefault();
    setBusy('bank');
    try {
      await mechanicService.updateBankDetails(bank);
      setSavedBank(true);
      showToast('Bank account saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const request = async () => {
    setBusy('payout');
    try {
      const { data: r } = await api.post('/payouts');
      showToast(`${pkr(r.payout.amount)} requested. We’ll tell you when it’s sent.`, 'success');
      await load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy('');
    }
  };
  const field = (key, label, required = true) => (
    <InputField label={label} name={key} value={bank[key]} onChange={(e) => setBank({ ...bank, [key]: e.target.value })} required={required} />
  );

  if (error) return <div className="widget"><p role="alert">{error}</p><Button onClick={load}>Try again</Button></div>;
  if (!data) return <LoadingSpinner />;
  const { balance, payouts } = data;

  return (
    <div className="mechanic-payouts-page">
      <div className="payouts-grid">
        <div className="widget balance-widget">
          <h4>Ready to be paid out</h4>
          <p className="balance-amount">{pkr(balance.available)}</p>
          {balance.requested > 0
            ? <p className="balance-note">{pkr(balance.requested)} is on its way to your account.</p>
            : <Button variant="primary" size="large" fullWidth onClick={request} disabled={busy !== '' || !savedBank || balance.available < 1}><Banknote /> Request payout</Button>}
          <p className="balance-note">
            {!savedBank ? 'Save your bank account first. ' : ''}
            This is what customers paid online{balance.fee > 0 ? `, after MechaSpare’s fee of ${pkr(balance.fee)}` : ''}. Cash and transfers go straight to you, so they aren’t counted here.
          </p>
        </div>
        <div className="widget bank-details-widget">
          <h4><Landmark /> Bank account for payouts</h4>
          <form onSubmit={saveBank}>
            {field('bankName', 'Bank or wallet name')}
            {field('accountTitle', 'Account holder name')}
            {field('accountNumber', 'Account number or IBAN')}
            {field('branchCode', 'Branch code (optional)', false)}
            <Button type="submit" disabled={busy !== ''}>{busy === 'bank' ? 'Saving…' : 'Save bank account'}</Button>
          </form>
        </div>
      </div>

      <div className="widget transaction-history-widget">
        <h3>Payout history</h3>
        <div className="transaction-list">
          {payouts.length === 0 ? <p className="no-data">No payouts yet.</p> : payouts.map((p) => (
            <div key={p._id} className="transaction-item">
              <div className="transaction-details">
                <strong>{STATUS[p.status]}</strong>
                <span>{date(p.decidedAt || p.createdAt)}{p.reference ? `, reference ${p.reference}` : ''}{p.note ? `. ${p.note}` : ''}</span>
              </div>
              <strong className={`transaction-amount ${p.status === 'paid' ? 'credit' : ''}`}>{pkr(p.amount)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default MechanicPayoutsPage;
