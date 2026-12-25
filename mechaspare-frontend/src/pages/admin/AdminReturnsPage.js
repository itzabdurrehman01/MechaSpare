// src/pages/admin/AdminReturnsPage.js — parts customers want to send back.
import React, { useCallback, useEffect, useState } from 'react';
import { Phone, RotateCcw } from 'lucide-react';
import api from '../../services/apiService';
import { useAdminStore } from '../../stores/adminStore';
import { useToast } from '../../contexts/ToastContext';
import PricePlate from '../../components/Cards/PricePlate';
import { Empty, Failed, PhotoRow, Skeleton, Tabs, day, pkr } from '../../components/Admin/AdminBits';

const REASON = { doesnt_fit: 'It doesn’t fit the car', wrong_part: 'They got the wrong part', damaged: 'It’s damaged or doesn’t work' };
const DONE = { refused: 'Refused', cancelled: 'Cancelled by the customer', refunded: 'Refunded' };
const ONLINE = ['jazzcash', 'easypaisa', 'card', 'sandbox'];

// Writes the message that goes to the customer.
const Answer = ({ accept, busy, onSend, onBack }) => {
  const [text, setText] = useState('');
  return (
    <form className="adm-reason" onSubmit={(e) => { e.preventDefault(); onSend(text.trim()); }}>
      <label>{accept ? 'How should they send the parts back? Give the address and phone number.' : 'Why can’t they return it? The customer sees this.'}
        <textarea rows={3} autoFocus required minLength={5} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="adm-actions">
        <button type="submit" className={`adm-btn ${accept ? 'adm-btn--main' : 'adm-btn--danger'}`} disabled={busy}>{accept ? 'Accept return' : 'Refuse return'}</button>
        <button type="button" className="adm-btn" onClick={onBack}>Go back</button>
      </div>
    </form>
  );
};

const RefundForm = ({ item, busy, onSend, onBack }) => {
  const { order } = item;
  const online = ONLINE.includes(order.paymentMethod);
  const most = (method) => order.total + (method === 'credit' ? order.creditUsed || 0 : 0) - (order.refundedAmount || 0);
  const first = online && item.suggestedRefund <= most('original') ? 'original' : 'credit';
  const [method, setMethod] = useState(first);
  const [amount, setAmount] = useState(Math.min(item.suggestedRefund, most(first)));
  const [restock, setRestock] = useState(item.reason !== 'damaged');
  const [note, setNote] = useState('');
  return (
    <form className="adm-reason" onSubmit={(e) => { e.preventDefault(); onSend({ amount: Number(amount), method, restock, note: note.trim() }); }}>
      <p>Refund only after you’ve received the parts and checked them.</p>
      <label className="adm-field"><span>Refund in PKR (up to {pkr(most(method))})</span><input type="number" required min={1} max={most(method)} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="adm-field"><span>Give it back as</span>
        <select value={method} onChange={(e) => setMethod(e.target.value)}>
          {online && <option value="original">The way they paid</option>}
          <option value="credit">MechaSpare credit</option>
        </select></label>
      <label className="adm-tick"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} /> Put the parts back in stock, they can be sold again</label>
      <label>Message to the customer (optional)<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="adm-actions">
        <button type="submit" className="adm-btn adm-btn--main" disabled={busy}>Refund {pkr(amount)}</button>
        <button type="button" className="adm-btn" onClick={onBack}>Go back</button>
      </div>
    </form>
  );
};

const ReturnCard = ({ item, onDone }) => {
  const { showToast } = useToast();
  const [form, setForm] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (path, body, message) => {
    setBusy(true);
    try {
      const { data } = await api.put(`/returns/${item._id}/${path}`, body);
      showToast(data.refundNote ? `${message}. ${data.refundNote}` : message, 'success');
      onDone();
    } catch (e) { showToast(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || 'Couldn’t save this', 'error'); setBusy(false); }
  };
  const back = () => setForm('');
  return (
    <li className="adm-card">
      <header>
        <div><h3>Order #{String(item.order?._id || item.order).slice(-6).toUpperCase()}</h3><p>{day(item.createdAt)}, {item.user?.name || 'Closed account'}</p></div>
        <PricePlate value={item.refund?.amount ?? item.suggestedRefund} size="sm" />
      </header>
      <ul className="adm-items">{item.items.map((i) => <li key={i.part}><b>{i.quantity} ×</b> {i.name}</li>)}</ul>
      <p>{REASON[item.reason]}{item.details ? ':' : '.'}</p>
      {item.details && <p className="adm-note" dir="auto">{item.details}</p>}
      {item.images?.length > 0 && <PhotoRow label="Photos from the customer" photos={item.images} />}
      {item.user?.phone && item.open && <ul className="adm-lines"><li><Phone size={16} /> <a href={`tel:${item.user.phone}`}>{item.user.phone}</a></li></ul>}
      {item.instructions && <p className="adm-note" dir="auto">You told them: {item.instructions}</p>}
      {!item.open && <p className="adm-note" dir="auto">{DONE[item.status]}{item.refund ? ` ${pkr(item.refund.amount)} ${item.refund.method === 'credit' ? 'as credit' : 'to the way they paid'} on ${day(item.refund.at)}. ${item.restocked ? 'Parts are back in stock.' : 'Parts were not put back in stock.'}` : '.'}{item.note ? ` ${item.note}` : ''}</p>}
      {form === 'accept' && <Answer accept busy={busy} onBack={back} onSend={(message) => send('decide', { accept: true, message }, 'Return accepted')} />}
      {form === 'refuse' && <Answer busy={busy} onBack={back} onSend={(message) => send('decide', { accept: false, message }, 'Return refused')} />}
      {form === 'refund' && <RefundForm item={item} busy={busy} onBack={back} onSend={(body) => send('refund', body, 'Refunded')} />}
      {!form && item.status === 'requested' && (
        <div className="adm-actions">
          <button type="button" className="adm-btn adm-btn--main" onClick={() => setForm('accept')}>Accept</button>
          <button type="button" className="adm-btn" onClick={() => setForm('refuse')}>Refuse</button>
        </div>
      )}
      {!form && item.status === 'approved' && <div className="adm-actions"><button type="button" className="adm-btn adm-btn--main" onClick={() => setForm('refund')}>The parts arrived</button></div>}
    </li>
  );
};

const AdminReturnsPage = () => {
  const refreshCounts = useAdminStore((s) => s.refresh);
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    let live = true;
    setList(null);
    setError('');
    api.get('/returns', { params: { status } }).then((r) => live && setList(r.data.returns)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status]);
  useEffect(() => load(), [load]);
  return (
    <>
      <div className="adm-bar"><Tabs label="Returns" value={status} onChange={setStatus} options={[['open', 'Waiting'], ['closed', 'Finished']]} /></div>
      {error ? <Failed message={error} onRetry={load} /> : !list ? <Skeleton /> : list.length === 0 ? (
        <Empty icon={RotateCcw} title={status === 'open' ? 'No returns waiting' : 'No finished returns'}>When a customer wants to send a part back, it shows up here.</Empty>
      ) : <ul className="adm-grid">{list.map((r) => <ReturnCard key={r._id} item={r} onDone={() => { load(); refreshCounts(); }} />)}</ul>}
    </>
  );
};

export default AdminReturnsPage;
