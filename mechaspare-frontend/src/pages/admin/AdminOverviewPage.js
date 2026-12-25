// src/pages/admin/AdminOverviewPage.js — what needs doing now, then how the business is going.
import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { UserCheck, PackageCheck, Scale, Inbox, Boxes, ArrowRight, Check, Banknote, Bug, HardDriveDownload, RotateCcw } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { useAdminStore } from '../../stores/adminStore';
import { AnalyticsPanel } from '../../components/Admin/AdminTools';

const TASKS = [
  { key: 'mechanics', to: '/admin/mechanics', icon: UserCheck, one: 'mechanic to check', many: 'mechanics to check', clear: 'No mechanics waiting', tone: 'yellow' },
  { key: 'orders', to: '/admin/orders', icon: PackageCheck, one: 'order to send', many: 'orders to send', clear: 'No orders to send', tone: 'blue' },
  { key: 'returns', to: '/admin/returns', icon: RotateCcw, one: 'return to handle', many: 'returns to handle', clear: 'No returns waiting', tone: 'purple' },
  { key: 'problems', to: '/admin/problems', icon: Scale, one: 'problem to settle', many: 'problems to settle', clear: 'No problems reported', tone: 'red' },
  { key: 'support', to: '/admin/support', icon: Inbox, one: 'new message', many: 'new messages', clear: 'Inbox is empty', tone: 'purple' },
  { key: 'payouts', to: '/admin/payouts', icon: Banknote, one: 'payout or top-up to check', many: 'payouts and top-ups to check', clear: 'No payouts or top-ups waiting', tone: 'yellow' },
  { key: 'lowStock', to: '/admin/parts?show=low', icon: Boxes, one: 'part running low', many: 'parts running low', clear: 'Stock looks fine', tone: 'green' },
  { key: 'errors', to: '/admin/errors', icon: Bug, one: 'error to look at', many: 'errors to look at', clear: 'Nothing is broken', tone: 'red' },
  { key: 'backup', to: '/admin/settings', icon: HardDriveDownload, one: 'backup to download', many: 'backups to download', clear: 'Backup is recent', tone: 'blue' },
];

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

const AdminOverviewPage = () => {
  const { user } = useAuth();
  const { counts, refresh } = useAdminStore();
  useEffect(() => { if (!counts) refresh(); }, [counts, refresh]);
  const waiting = counts ? Object.values(counts).reduce((a, b) => a + (b || 0), 0) : null;

  return (
    <>
      <div className="adm-hello">
        <h2>{greeting()}, {user?.name?.split(' ')[0] || 'there'}</h2>
        <p>{waiting === null ? 'Checking what’s waiting…' : waiting === 0 ? 'Everything is up to date.' : `${waiting} ${waiting === 1 ? 'thing needs' : 'things need'} your attention.`}</p>
      </div>

      <ul className="adm-tasks">
        {TASKS.map(({ key, to, icon: Icon, one, many, clear, tone }) => {
          const n = counts?.[key];
          return (
            <li key={key}>
              <Link to={to} className={`adm-task adm-task--${tone} ${n === 0 ? 'is-clear' : ''}`}>
                <span className="adm-task__icon"><Icon size={22} /></span>
                {n === 0 ? <Check className="adm-task__done" size={34} aria-hidden="true" /> : <strong>{n ?? '–'}</strong>}
                <span className="adm-task__label">{n === 0 ? clear : n === 1 ? one : many}</span>
                <ArrowRight className="adm-task__go" size={18} aria-hidden="true" />
              </Link>
            </li>
          );
        })}
      </ul>

      <AnalyticsPanel />
    </>
  );
};

export default AdminOverviewPage;
