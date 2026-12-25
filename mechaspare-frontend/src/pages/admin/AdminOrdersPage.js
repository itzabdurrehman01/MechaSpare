// src/pages/admin/AdminOrdersPage.js — move parts orders from paid to delivered.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, MapPin, PackageCheck, Phone } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { useAdminStore } from '../../stores/adminStore';
import { useToast } from '../../contexts/ToastContext';
import PricePlate from '../../components/Cards/PricePlate';
import { Empty, ExportBox, Failed, Pager, Skeleton, Tabs, day } from '../../components/Admin/AdminBits';

const TABS = [['', 'All'], ['pending', 'New'], ['processing', 'Packing'], ['shipped', 'On the way'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
const STEPS = [['pending', 'New'], ['processing', 'Packing'], ['shipped', 'On the way'], ['delivered', 'Delivered']];
const NEXT = { pending: ['processing', 'Start packing'], processing: ['shipped', 'Mark as sent'], shipped: ['delivered', 'Mark as delivered'] };
const METHOD = { cod: 'Cash on delivery', transfer: 'Transfer', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'Card', sandbox: 'Test payment' };

const OrderCard = ({ order, onChange }) => {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const at = STEPS.findIndex(([s]) => s === order.orderStatus);
  const next = NEXT[order.orderStatus];
  const a = order.shippingAddress || {};

  const move = async (status) => {
    if (status === 'cancelled' && !window.confirm(order.paymentStatus === 'paid' && order.paymentMethod !== 'cod' ? 'Cancel this order? Its items go back into stock. The customer has already paid, so you need to send the money back yourself.' : 'Cancel this order? Its items go back into stock.')) return;
    setBusy(true);
    try {
      const updated = await adminService.updateOrderStatus(order._id, status);
      onChange({ ...order, orderStatus: updated.orderStatus, paymentStatus: updated.paymentStatus });
      showToast(status === 'cancelled' ? 'Order cancelled' : `Order moved to “${STEPS.find(([s]) => s === status)[1]}”`, 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const checkTransfer = async (received) => {
    if (!received && !window.confirm('Tell the customer you couldn’t find this transfer? They get 24 hours to enter the ID again.')) return;
    setBusy(true);
    try {
      const updated = await adminService.checkTransfer(order._id, received);
      onChange({ ...order, paymentStatus: updated.paymentStatus, transfer: updated.transfer });
      showToast(received ? 'Payment confirmed' : 'The customer has been told', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const waitingForMoney = order.paymentMethod && order.paymentMethod !== 'cod' && order.paymentStatus !== 'paid';
  const transferSent = order.paymentMethod === 'transfer' && order.paymentStatus === 'pending' && order.orderStatus !== 'cancelled' && order.transfer?.sentAt;

  return (
    <li className="adm-card adm-order">
      <header>
        <div><h3>Order #{order._id.slice(-6).toUpperCase()}</h3><p>{day(order.createdAt)}, {order.user?.name || a.fullName}</p></div>
        <PricePlate value={order.total} size="sm" />
      </header>
      {order.orderStatus === 'cancelled' ? <span className="status-badge status-cancelled">Cancelled</span> : (
        <ol className="adm-steps" style={{ '--done': at / (STEPS.length - 1) }}>
          {STEPS.map(([s, text], i) => (
            <li key={s} className={i < at || order.orderStatus === 'delivered' ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
              <span>{(i < at || order.orderStatus === 'delivered') && <Check size={13} />}</span>{text}
            </li>
          ))}
        </ol>
      )}
      <ul className="adm-items">{(order.items || []).map((i) => <li key={i.part}><b>{i.quantity} ×</b> {i.name}</li>)}</ul>
      <ul className="adm-lines">
        <li><MapPin size={16} /> {[a.addressLine1, a.addressLine2, a.city].filter(Boolean).join(', ')}</li>
        {a.phone && <li><Phone size={16} /> <a href={`tel:${a.phone}`}>{a.phone}</a></li>}
      </ul>
      <p className="adm-note">{METHOD[order.paymentMethod] || order.paymentMethod}, {order.paymentStatus === 'pending' ? 'not paid yet' : order.paymentStatus}{order.fitting?.requested ? `. Customer wants it fitted${order.fitting.price ? ` for PKR ${order.fitting.price.toLocaleString('en-US')}` : ''}.` : ''}</p>
      {transferSent && (
        <div className="adm-reason">
          <p>The customer says they sent the money. Transaction ID: <strong dir="ltr">{order.transfer.reference}</strong>. Check your bank or wallet app before you confirm.</p>
          <div className="adm-actions">
            <button type="button" className="adm-btn adm-btn--main" disabled={busy} onClick={() => checkTransfer(true)}>Money arrived</button>
            <button type="button" className="adm-btn" disabled={busy} onClick={() => checkTransfer(false)}>Can’t find it</button>
          </div>
        </div>
      )}
      {next && (
        <div className="adm-actions">
          {!waitingForMoney && <button type="button" className="adm-btn adm-btn--main" disabled={busy} onClick={() => move(next[0])}>{next[1]}</button>}
          <button type="button" className="adm-btn" disabled={busy} onClick={() => move('cancelled')}>Cancel order</button>
        </div>
      )}
    </li>
  );
};

const AdminOrdersPage = () => {
  const refreshCounts = useAdminStore((s) => s.refresh);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    let live = true;
    setData(null);
    setError('');
    adminService.getOrders({ status: status || undefined, page, limit: 12 }).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status, page]);
  useEffect(() => load(), [load]);

  const change = (order) => {
    setData((d) => ({ ...d, orders: d.orders.map((o) => (o._id === order._id ? order : o)) }));
    refreshCounts();
  };

  return (
    <>
      <div className="adm-bar"><Tabs label="Order status" value={status} onChange={(s) => { setStatus(s); setPage(1); }} options={TABS} /></div>
      <ExportBox what="orders" title="All orders" />
      {error ? <Failed message={error} onRetry={load} /> : !data ? <Skeleton /> : data.orders.length === 0 ? (
        <Empty icon={PackageCheck} title={status ? 'No orders here' : 'No orders yet'}>{status ? 'Choose another status to see more.' : 'When someone buys a part, the order shows up here.'}</Empty>
      ) : <ul className="adm-grid">{data.orders.map((o) => <OrderCard key={o._id} order={o} onChange={change} />)}</ul>}
      {data && <Pager page={page} pages={data.pagination.pages} onPage={setPage} />}
    </>
  );
};

export default AdminOrdersPage;
