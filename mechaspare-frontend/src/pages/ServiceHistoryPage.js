// src/pages/ServiceHistoryPage.js — your mechanic jobs and parts orders

import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Wrench, Package, ChevronRight, Star } from 'lucide-react';
import Button from '../components/UI/Button';
import SkeletonLoader from '../components/UI/SkeletonLoader';
import { accountService } from '../services/accountService';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { useToast } from '../contexts/ToastContext';
import ReceiptButton from '../components/UI/ReceiptButton';
import { useT } from '../i18n';
import ReportProblem from '../components/UI/ReportProblem';
import { ReturnButton, ReturnStatus } from '../components/UI/ReturnParts';
import TransferPanel from '../components/UI/TransferPanel';
import './ServiceHistoryPage.scss';

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-PK')}`;
const date = (d) => new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
const label = (s) => String(s || '').replace(/_/g, ' ');
const LIVE = ['pending', 'assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress'];

const ServiceHistoryPage = () => {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') === 'orders' ? 'orders' : 'jobs');
  const [jobs, setJobs] = useState(null);
  const [orders, setOrders] = useState(null);
  const { showToast } = useToast();
  const t = useT();
  const navigate = useNavigate();
  const [sending, setSending] = useState(null);
  const sendMechanic = async (order) => {
    setSending(order._id);
    try {
      await orderService.startFitting(order._id);
      navigate('/request-service');
    } catch (e) {
      showToast(e.message, 'error');
      setSending(null);
    }
  };
  const [error, setError] = useState('');

  const loadOrders = () => orderService.getOrders().then(setOrders).catch(() => setOrders((list) => list || []));
  useEffect(() => {
    accountService.serviceHistory().then(setJobs).catch((e) => { setJobs([]); setError(e.message); });
    loadOrders();
  }, []);

  const renderJobs = () => {
    if (jobs === null) return <SkeletonLoader type="row" count={3} />;
    if (jobs.length === 0) {
      return (
        <div className="empty-state">
          <Wrench className="empty-icon" />
          <h3>{t('No mechanic jobs yet')}</h3>
          <p>{t('When you book a mechanic, the job and its receipt show up here.')}</p>
          <Link to="/request-service"><Button size="large">{t('Get a mechanic')}</Button></Link>
        </div>
      );
    }
    return (
      <ul className="hist-list">
        {jobs.map((j) => {
          const live = LIVE.includes(j.status);
          const unpaid = j.status === 'completed' && j.payment?.status !== 'paid';
          const to = j.status === 'pending' ? '/request-service' : `/track/${j._id}`;
          return (
            <li key={j._id}>
              <Link to={to} className={`hist-item ${live || unpaid ? 'is-live' : ''}`}>
                <span className="hist-item__icon"><Wrench size={20} /></span>
                <div className="hist-item__main">
                  <strong>{j.issue}</strong>
                  <span>{j.vehicle?.make} {j.vehicle?.model}, {date(j.createdAt)}{j.mechanic?.user?.name ? `, ${j.mechanic.user.name}` : ''}</span>
                  {j.rating?.customerRating && <span className="hist-item__rated"><Star size={13} />{' '}{t('You rated {customerRating}', { customerRating: j.rating.customerRating })}</span>}
                </div>
                <div className="hist-item__end">
                  <strong>{j.guaranteeOf && !j.pricing?.finalPrice ? t('Free') : pkr(j.pricing?.finalPrice ?? j.pricing?.customerOffer)}</strong>
                  <span className={`status-badge status-${unpaid ? 'pending' : j.status}`}>{unpaid ? t('to pay') : t(label(j.status))}</span>
                </div>
                <ChevronRight size={18} className="hist-item__chev" />
              </Link>
            </li>
          );
        })}
      </ul>
    );
  };

  const renderOrders = () => {
    if (orders === null) return <SkeletonLoader type="row" count={2} />;
    if (orders.length === 0) {
      return (
        <div className="empty-state">
          <Package className="empty-icon" />
          <h3>{t('No orders yet')}</h3>
          <p>{t('Parts you buy show up here with their delivery status.')}</p>
          <Link to="/spare-parts"><Button size="large">{t('Shop spare parts')}</Button></Link>
        </div>
      );
    }
    return (
      <ul className="hist-list">
        {orders.map((o) => (
          <li key={o._id}>
            <div className="hist-item">
              <span className="hist-item__icon"><Package size={20} /></span>
              <div className="hist-item__main">
                <strong>{(o.items || []).map((i) => `${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''}`).join(', ')}</strong>
                <span>{t('Order {x}, {createdAt}, {city}', { x: String(o._id).slice(-6).toUpperCase(), createdAt: date(o.createdAt), city: o.shippingAddress?.city })}</span>
                <span className="hist-item__pay">
                  {o.paymentStatus === 'paid' ? (o.paymentMethod === 'cod' ? t('Paid on delivery') : o.paymentMethod === 'transfer' ? t('Paid by transfer') : t('Paid online'))
                    : o.paymentStatus === 'refunded' ? t('Refunded')
                    : o.paymentMethod && o.paymentMethod !== 'cod' ? t('Waiting for payment') : t('Pay on delivery')}
                </span>
                {(() => {
                  const status = o.orderStatus || o.status || 'pending';
                  const unpaidOnline = o.paymentMethod && !['cod', 'transfer'].includes(o.paymentMethod) && o.paymentStatus !== 'paid' && status === 'pending';
                  const fitJob = o.fitting?.serviceRequest?.status !== 'cancelled' ? o.fitting?.serviceRequest : null;
                  const canFit = o.fitting?.requested && !fitJob && status !== 'cancelled';
                  const booked = canFit && o.fitting.price > 0;
                  return (
                    <span className="hist-item__actions">
                      {unpaidOnline && (
                        <button type="button" className="hist-item__btn" onClick={() => paymentService.payOnline({ kind: 'order', ref: o._id, provider: o.paymentMethod }).catch((e) => showToast(e.message, 'error'))}>
                          {t('Pay now')}
                        </button>
                      )}
                      {booked && status === 'delivered' && (
                        <button type="button" className="hist-item__btn" disabled={sending === o._id} onClick={() => sendMechanic(o)}>{t('Send my mechanic')}</button>
                      )}
                      {booked && status !== 'delivered' && <span className="hist-item__note">{t('Fitting booked for {price}. Send the mechanic once your parts arrive.', { price: pkr(o.fitting.price) })}</span>}
                      {fitJob && <Link className="hist-item__btn" to={fitJob.status === 'pending' ? '/request-service' : `/track/${fitJob._id}`}>{t('See the fitting job')}</Link>}
                      {canFit && !booked && <Link className="hist-item__btn" to={`/request-service?fit=${o._id}`}>{t('Book fitting')}</Link>}
                      {status !== 'cancelled' && <ReceiptButton kind="order" refId={o._id} className="hist-item__btn" label={o.paymentStatus === 'pending' ? t('Order summary') : t('Receipt')} />}
                      <ReturnButton order={o} className="hist-item__btn" onDone={loadOrders} />
                      <ReportProblem kind="order" refId={o._id} />
                    </span>
                  );
                })()}
              </div>
              <div className="hist-item__end">
                <strong>{pkr(o.total)}</strong>
                <span className={`status-badge status-${o.orderStatus || o.status || 'pending'}`}>{t(label(o.orderStatus || o.status || 'pending'))}</span>
              </div>
            </div>
            <ReturnStatus order={o} onDone={loadOrders} />
            {o.paymentMethod === 'transfer' && o.paymentStatus === 'pending' && o.orderStatus !== 'cancelled' && (
              <TransferPanel order={o} onChange={(order) => setOrders((list) => list.map((x) => (x._id === order._id ? order : x)))} />
            )}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="history">
      <header className="page-head">
        <h1>{t('Your services and orders')}</h1>
        <p>{t('Mechanic jobs and spare-part orders you’ve made with MechaSpare.')}</p>
      </header>
      <div className="tabs history__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'jobs'} className={tab === 'jobs' ? 'is-on' : ''} onClick={() => setTab('jobs')}>
          {t('Mechanic jobs{x}', { x: jobs ? ` (${jobs.length})` : '' })}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'orders'} className={tab === 'orders' ? 'is-on' : ''} onClick={() => setTab('orders')}>
          {t('Parts orders{x}', { x: orders ? ` (${orders.length})` : '' })}
        </button>
      </div>
      {error && tab === 'jobs' && <p className="error-state">{t(error)}</p>}
      {tab === 'jobs' ? renderJobs() : renderOrders()}
    </div>
  );
};

export default ServiceHistoryPage;
