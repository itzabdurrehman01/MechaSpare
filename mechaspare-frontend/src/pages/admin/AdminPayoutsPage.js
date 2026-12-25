// src/pages/admin/AdminPayoutsPage.js — mechanics asking for the money customers paid online.
import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Copy } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { useAdminStore } from '../../stores/adminStore';
import PricePlate from '../../components/Cards/PricePlate';
import { Empty, ExportBox, Failed, ReasonForm, Skeleton, Tabs, day, pkr } from '../../components/Admin/AdminBits';

const TABS = [['requested', 'To pay'], ['paid', 'Paid'], ['rejected', 'Turned down']];

const PayoutCard = ({ p, onDone }) => {
  const { showToast } = useToast();
  const [mode, setMode] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const person = p.mechanic?.user;
  const name = person?.name || 'Mechanic';

  const act = async (path, payload, message) => {
    setBusy(true);
    try {
      await api.put(`/payouts/${p._id}/${path}`, payload);
      showToast(message, 'success');
      onDone();
    } catch (e) {
      showToast(e.message, 'error');
      setBusy(false);
    }
  };
  const copy = () => navigator.clipboard?.writeText(p.bank.accountNumber).then(() => showToast('Account number copied', 'success')).catch(() => {});

  return (
    <li className="adm-card">
      <header>
        <span className="adm-face" aria-hidden="true">{name.charAt(0)}</span>
        <div><h3>{name}</h3><p>Asked on {day(p.createdAt)}</p></div>
        <PricePlate value={p.amount} />
      </header>
      <dl className="adm-facts adm-facts--plain">
        <div><dt>Bank</dt><dd>{p.bank?.bankName}{p.bank?.branchCode ? `, branch ${p.bank.branchCode}` : ''}</dd></div>
        <div><dt>Name</dt><dd>{p.bank?.accountTitle}</dd></div>
        <div><dt>Account</dt><dd>{p.bank?.accountNumber}</dd></div>
        {person?.phone && <div><dt>Phone</dt><dd><a href={`tel:${person.phone}`}>{person.phone}</a></dd></div>}
        {p.reference && <div><dt>Reference</dt><dd>{p.reference}</dd></div>}
        {p.note && <div><dt>Reason</dt><dd>{p.note}</dd></div>}
        {p.decidedAt && <div><dt>{p.status === 'paid' ? 'Paid on' : 'Decided'}</dt><dd>{day(p.decidedAt)}</dd></div>}
      </dl>
      {p.status === 'requested' && mode === '' && (
        <div className="adm-actions">
          <button type="button" className="adm-btn adm-btn--main" onClick={() => setMode('pay')}>I’ve sent the money</button>
          <button type="button" className="adm-btn" onClick={copy}><Copy size={16} /> Copy account</button>
          <button type="button" className="adm-btn" onClick={() => setMode('reject')}>Turn down</button>
        </div>
      )}
      {mode === 'pay' && (
        <form className="adm-reason" onSubmit={(e) => { e.preventDefault(); act('paid', { reference: reference.trim() }, `${name} has been told the money is on its way`); }}>
          <label className="adm-field"><span>Reference from your bank or wallet</span><input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} autoFocus required /></label>
          <p className="adm-note">This only records the transfer. Send {pkr(p.amount)} from your own bank or wallet first.</p>
          <div className="adm-actions">
            <button type="submit" className="adm-btn adm-btn--main" disabled={busy || reference.trim().length < 3}>Mark {pkr(p.amount)} as paid</button>
            <button type="button" className="adm-btn" onClick={() => setMode('')}>Go back</button>
          </div>
        </form>
      )}
      {mode === 'reject' && <ReasonForm label="Why? The mechanic sees this." confirm="Turn down" busy={busy} onCancel={() => setMode('')} onConfirm={(note) => act('reject', { note }, 'Turned down')} />}
    </li>
  );
};

// Mechanics who sent money to their wallet by transfer.
const TopUps = ({ onChange }) => {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const [rejecting, setRejecting] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api.get('/wallet/topups').then((r) => setList(r.data.topups)).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  const settle = async (x, received, note) => {
    if (received && !window.confirm(`Did ${pkr(x.amount)} with ID ${x.reference} arrive in your account? It’s added to the mechanic’s wallet.`)) return;
    setBusy(true);
    try { await api.put(`/wallet/topups/${x._id}`, { received, note }); showToast(received ? 'Added to their wallet' : 'The mechanic has been told', 'success'); setRejecting(''); } catch (e) { showToast(e.message, 'error'); }
    setBusy(false);
    load(); onChange();
  };
  return list.map((x) => (
    <section key={x._id} className="adm-alert">
      <h2>{x.mechanic?.user?.name || 'A mechanic'} says they paid in {pkr(x.amount)}</h2>
      <span>Transaction ID {x.reference}, {day(x.createdAt)}{x.account ? `, ${x.account}` : ''}</span>
      {rejecting === x._id ? <ReasonForm label="Why? The mechanic sees this." initial="We couldn’t find this transfer. Check the ID and send it again." confirm="It didn’t arrive" busy={busy} onConfirm={(note) => settle(x, false, note)} onCancel={() => setRejecting('')} /> : (
        <div className="adm-alert__actions"><button type="button" className="adm-btn adm-btn--main" disabled={busy} onClick={() => settle(x, true)}>It arrived</button><button type="button" className="adm-btn" onClick={() => setRejecting(x._id)}>Not found</button></div>
      )}
    </section>
  ));
};

const AdminPayoutsPage = () => {
  const [status, setStatus] = useState('requested');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const refreshCounts = useAdminStore((s) => s.refresh);
  const load = useCallback(() => {
    let live = true;
    setList(null);
    setError('');
    api.get('/payouts', { params: { status } }).then((r) => live && setList(r.data.payouts)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status]);
  useEffect(() => load(), [load]);

  return (
    <>
      <TopUps onChange={refreshCounts} />
      <div className="adm-bar"><Tabs label="Payouts" value={status} onChange={setStatus} options={TABS} /></div>
      <ExportBox what="earnings" title="All finished jobs, with your fee" />
      {error ? <Failed message={error} onRetry={load} /> : list === null ? <Skeleton /> : list.length === 0 ? (
        <Empty icon={Banknote} title={status === 'requested' ? 'Nobody is waiting for money' : 'Nothing here'}>
          {status === 'requested' ? 'When customers pay online, mechanics ask for their share here. Cash goes straight to the mechanic.' : 'Choose another tab to see more.'}
        </Empty>
      ) : <ul className="adm-grid">{list.map((p) => <PayoutCard key={p._id} p={p} onDone={() => { load(); refreshCounts(); }} />)}</ul>}
    </>
  );
};

export default AdminPayoutsPage;
