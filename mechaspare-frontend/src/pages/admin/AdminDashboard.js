import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  Wrench,
  Package,
  DollarSign,
  Clock,
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import Card from '../../components/UI/Card';
import Button from '../../components/UI/Button';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import { adminService } from '../../services/adminService';
import { useToast } from '../../contexts/ToastContext';
import AdminPartsPanel from '../../components/Admin/AdminPartsPanel';
import AdminSupportPanel from '../../components/Admin/AdminSupportPanel';
import './AdminDashboard.scss';
import DocReview from '../../components/Admin/DocReview';
import { AnalyticsPanel, DisputesPanel, PromosPanel, SettingsPanel } from '../../components/Admin/AdminTools';

const ORDER_STEPS = ['pending', 'processing', 'shipped', 'delivered'];

const formatPKR = (value) => `PKR ${Math.round(Number(value) || 0).toLocaleString()}`;
const formatDate = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const label = (status = '') => status.replace(/_/g, ' ');

const AdminDashboard = () => {
  const { showToast } = useToast();
  const [stats, setStats] = useState(null);
  const [pendingMechanics, setPendingMechanics] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentServices, setRecentServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    setError('');
    try {
      const [statsData, mechanicsData, ordersData, servicesData] = await Promise.all([
        adminService.getDashboardStats(),
        adminService.getMechanics({ status: 'pending', limit: 10 }),
        adminService.getOrders({ limit: 6 }),
        adminService.getServiceRequests({ limit: 6 })
      ]);
      setStats(statsData);
      setPendingMechanics(mechanicsData.mechanics || []);
      setRecentOrders(ordersData.orders || []);
      setRecentServices(servicesData.serviceRequests || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleVerify = async (mechanic, status) => {
    let reason;
    if (status === 'rejected') {
      reason = window.prompt(`Reason for rejecting ${mechanic.user?.name || 'this mechanic'}?`);
      if (reason === null) return;
    }
    setBusyId(mechanic._id);
    try {
      await adminService.verifyMechanic(mechanic._id, status, reason || undefined);
      setPendingMechanics((list) => list.filter((m) => m._id !== mechanic._id));
      showToast(`${mechanic.user?.name || 'Mechanic'} ${status}`, status === 'approved' ? 'success' : 'info');
      adminService.getDashboardStats().then(setStats).catch(() => {});
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatus = async (order, status) => {
    if (status === 'cancelled' && !window.confirm('Cancel this order? Its items go back into stock.')) return;
    setBusyId(order._id);
    try {
      const updated = await adminService.updateOrderStatus(order._id, status);
      setRecentOrders((list) => list.map((o) => (o._id === order._id ? { ...o, ...updated, user: o.user } : o)));
      showToast(`Order marked ${status}`, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error && !stats) {
    return (
      <div className="admin-dashboard">
        <Card variant="default" padding="large">
          <div className="admin-dashboard__error">
            <AlertTriangle size={28} />
            <div>
              <h3>Couldn't load the dashboard</h3>
              <p>{error}</p>
            </div>
            <Button onClick={() => { setLoading(true); fetchDashboardData(); }}>Try again</Button>
          </div>
        </Card>
      </div>
    );
  }

  const overview = stats?.overview || {};
  const revenue = stats?.revenue || {};
  const growth = stats?.growth || {};

  const statCards = [
    { title: 'Total Users', value: (overview.totalUsers || 0).toLocaleString(), icon: Users, color: 'blue', note: `+${growth.newUsersLast7Days || 0} this week` },
    { title: 'Approved Mechanics', value: (overview.verifiedMechanics || 0).toLocaleString(), icon: Wrench, color: 'green', note: `${overview.pendingMechanics || 0} awaiting review` },
    { title: 'Parts Orders', value: (overview.totalOrders || 0).toLocaleString(), icon: Package, color: 'purple', note: formatPKR(revenue.orderRevenue) },
    { title: 'Total Revenue', value: formatPKR(revenue.totalRevenue), icon: DollarSign, color: 'yellow', note: `${formatPKR(revenue.serviceRevenue)} from services` },
    { title: 'Open Service Requests', value: (overview.pendingServices || 0).toLocaleString(), icon: Clock, color: 'orange', note: `${overview.completedServices || 0} completed` },
    { title: 'Low Stock Items', value: (overview.lowStockParts || 0).toLocaleString(), icon: AlertTriangle, color: 'red', note: `${overview.totalSpareParts || 0} parts listed` }
  ];

  return (
    <div className="admin-dashboard">
      <div className="admin-dashboard__header admin-dashboard__header--row">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Platform activity across services, mechanics and parts orders.</p>
        </div>
        <Button variant="outline" size="small" onClick={() => { setLoading(true); fetchDashboardData(); }}>
          <RefreshCw size={16} /> Refresh
        </Button>
      </div>

      <div className="admin-dashboard__stats">
        {statCards.map((stat, index) => (
          <motion.div key={stat.title} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
            <Card variant="elevated" padding="medium" hover>
              <div className="stat-card">
                <div className="stat-card__header">
                  <div className={`stat-card__icon stat-card__icon--${stat.color}`}>
                    <stat.icon size={24} />
                  </div>
                </div>
                <div className="stat-card__content">
                  <h3 className="stat-card__value">{stat.value}</h3>
                  <p className="stat-card__title">{stat.title}</p>
                  <p className="stat-card__note">{stat.note}</p>
                </div>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      <AnalyticsPanel />
      <DisputesPanel />

      <div className="admin-dashboard__section admin-dashboard__section--full">
        <div className="section-header">
          <h2><ShieldCheck size={20} /> Mechanic approvals</h2>
          <span className="section-header__count">{pendingMechanics.length} pending</span>
        </div>
        <Card variant="default" padding="none">
          {pendingMechanics.length === 0 ? (
            <div className="admin-dashboard__empty">
              <CheckCircle size={22} />
              <p>No mechanics waiting for approval. New sign-ups appear here and stay hidden from customers until approved.</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mechanic</th>
                    <th>License</th>
                    <th>Specialties</th>
                    <th>Experience</th>
                    <th>Min. price</th>
                    <th>Signed up</th>
                    <th>Documents</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingMechanics.map((m) => (
                    <tr key={m._id}>
                      <td>
                        <div className="cell-primary">{m.user?.name || 'Unknown'}</div>
                        <div className="cell-secondary">{m.user?.email} · {m.user?.phone}</div>
                      </td>
                      <td>{m.licenseNumber}</td>
                      <td>{m.specialties?.length ? m.specialties.join(', ') : '—'}</td>
                      <td>{m.experience} yrs</td>
                      <td>{formatPKR(m.minPrice)}</td>
                      <td>{formatDate(m.createdAt)}</td>
                      <td><DocReview mechanicId={m._id} /></td>
                      <td>
                        <div className="row-actions">
                          <Button size="small" loading={busyId === m._id} onClick={() => handleVerify(m, 'approved')}>
                            <CheckCircle size={14} /> Approve
                          </Button>
                          <Button size="small" variant="ghost" disabled={busyId === m._id} onClick={() => handleVerify(m, 'rejected')}>
                            <XCircle size={14} /> Reject
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="admin-dashboard__content">
        <AdminSupportPanel />

        <AdminPartsPanel />

        <div className="admin-dashboard__section">
          <div className="section-header">
            <h2>Recent orders</h2>
          </div>
          <Card variant="default" padding="none">
            {recentOrders.length === 0 ? (
              <div className="admin-dashboard__empty"><p>No parts orders yet.</p></div>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Total</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((order) => {
                      const closed = ['delivered', 'cancelled'].includes(order.orderStatus);
                      return (
                        <tr key={order._id}>
                          <td>
                            <div className="cell-primary">#{order._id.slice(-6).toUpperCase()}</div>
                            <div className="cell-secondary">{formatDate(order.createdAt)}</div>
                          </td>
                          <td>{order.user?.name || order.shippingAddress?.fullName}</td>
                          <td>{formatPKR(order.total)}</td>
                          <td>
                            {closed ? (
                              <span className={`status-badge status-badge--${order.orderStatus}`}>{order.orderStatus}</span>
                            ) : (
                              <select
                                className="status-select"
                                value={order.orderStatus}
                                disabled={busyId === order._id}
                                onChange={(e) => handleOrderStatus(order, e.target.value)}
                                aria-label="Order status"
                              >
                                {ORDER_STEPS.map((s) => <option key={s} value={s}>{s}</option>)}
                                <option value="cancelled">cancelled</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        <div className="admin-dashboard__section">
          <div className="section-header">
            <h2>Recent service requests</h2>
          </div>
          <Card variant="default" padding="none">
            {recentServices.length === 0 ? (
              <div className="admin-dashboard__empty"><p>No service requests yet.</p></div>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Request</th>
                      <th>Customer</th>
                      <th>Mechanic</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentServices.map((service) => (
                      <tr key={service._id}>
                        <td>
                          <div className="cell-primary">{service.vehicle?.make} {service.vehicle?.model}</div>
                          <div className="cell-secondary">{label(service.serviceType)} · {formatDate(service.createdAt)}</div>
                        </td>
                        <td>{service.customer?.name || '—'}</td>
                        <td>{service.mechanic?.user?.name || 'Unassigned'}</td>
                        <td>
                          <span className={`status-badge status-badge--${service.status}`}>{label(service.status)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
      <PromosPanel />
      <SettingsPanel />
    </div>
  );
};

export default AdminDashboard;
