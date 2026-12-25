// src/components/Layout/AdminLayout.js
// Frame for the admin portal: sidebar on computers, tab bar and "More" sheet on phones.
import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  LayoutDashboard, UserCheck, Radar, PackageCheck, Boxes, Scale, Inbox, TicketPercent,
  SlidersHorizontal, LogOut, Banknote, Siren, Bug, Sun, Moon, Globe, RotateCcw, MoreHorizontal, X, MapPinned, Map as MapIcon, Users,
} from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { useAdminStore } from '../../stores/adminStore';
import { useThemeStore } from '../../stores/themeStore';
import logo from '../../assets/images/logo.PNG';
import './MechanicLayout.scss';
import '../Admin/AdminPortal.scss';

const GROUPS = [
  { title: 'Today', links: [
    { to: '/admin', icon: LayoutDashboard, label: 'Overview' },
    { to: '/admin/mechanics', icon: UserCheck, label: 'Mechanics', count: 'mechanics' },
    { to: '/admin/live', icon: MapIcon, label: 'Live map' },
    { to: '/admin/jobs', icon: Radar, label: 'Jobs' },
    { to: '/admin/prices', icon: MapPinned, label: 'Area prices' },
    { to: '/admin/payouts', icon: Banknote, label: 'Payouts', count: 'payouts' },
  ] },
  { title: 'Shop', links: [
    { to: '/admin/orders', icon: PackageCheck, label: 'Orders', count: 'orders' },
    { to: '/admin/returns', icon: RotateCcw, label: 'Returns', count: 'returns' },
    { to: '/admin/parts', icon: Boxes, label: 'Parts', count: 'lowStock' },
    { to: '/admin/promos', icon: TicketPercent, label: 'Promo codes' },
  ] },
  { title: 'Customers', links: [
    { to: '/admin/problems', icon: Scale, label: 'Problems', count: 'problems' },
    { to: '/admin/people', icon: Users, label: 'Accounts' },
    { to: '/admin/support', icon: Inbox, label: 'Support', count: 'support' },
  ] },
  { title: 'Platform', links: [
    { to: '/admin/errors', icon: Bug, label: 'Errors', count: 'errors' },
    { to: '/admin/settings', icon: SlidersHorizontal, label: 'Settings' },
  ] },
];
const LINKS = GROUPS.flatMap((g) => g.links);
const TABS = ['/admin', '/admin/mechanics', '/admin/jobs', '/admin/orders'];

const Count = ({ n }) => (n > 0 ? <b className="adm-count" aria-label={`${n} waiting`}>{n > 99 ? '99+' : n}</b> : null);

const AdminLayout = () => {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { counts, refresh } = useAdminStore();
  const { theme, toggleTheme } = useThemeStore();
  const [more, setMore] = useState(false);

  // Keep the numbers fresh as the admin moves around, and every minute.
  useEffect(() => { setMore(false); refresh(); }, [pathname, refresh]);
  useEffect(() => { const t = setInterval(refresh, 60000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => {
    if (!more) return undefined;
    const close = (e) => e.key === 'Escape' && setMore(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [more]);

  const title = LINKS.find((l) => l.to === pathname.replace(/\/$/, ''))?.label || 'Admin portal';
  const rest = LINKS.filter((l) => !TABS.includes(l.to));
  const restCount = rest.reduce((sum, l) => sum + (counts?.[l.count] || 0), 0);
  const signOut = () => { logout(); navigate('/admin/login'); };
  const ThemeIcon = theme === 'light' ? Moon : Sun;
  const themeLabel = theme === 'light' ? 'Dark theme' : 'Light theme';

  return (
    <div className="portal portal--admin">
      <aside className="portal__side">
        <Link to="/admin" className="portal__brand">
          <img src={logo} alt="" width="32" height="32" />
          <span>MechaSpare</span>
          <em>Admin</em>
        </Link>
        <nav className="portal__nav" aria-label="Admin portal">
          {GROUPS.map((g) => (
            <div key={g.title} className="portal__group">
              <p>{g.title}</p>
              {g.links.map(({ to, icon: Icon, label, count }) => (
                <NavLink key={to} to={to} end><Icon size={19} /> <span>{label}</span><Count n={counts?.[count]} /></NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="portal__foot">
          <button type="button" onClick={toggleTheme}><ThemeIcon size={18} /> <span>{themeLabel}</span></button>
          <button type="button" onClick={signOut}><LogOut size={18} /> <span>Log out</span></button>
        </div>
      </aside>

      <div className="portal__main">
        <header className="portal__top">
          <h1>{title}</h1>
          <div className="portal__top-right">
            <Link to="/" className="adm-site"><Globe size={17} /> <span>View website</span></Link>
            <span className="portal__avatar" title={user?.name}>{user?.name?.charAt(0) || 'A'}</span>
          </div>
        </header>
        {counts?.alerts > 0 && <Link to="/admin/problems" className="adm-sos"><Siren size={18} aria-hidden="true" /> {counts.alerts === 1 ? 'Someone pressed the emergency button' : `${counts.alerts} people pressed the emergency button`}. Open it</Link>}
        {/* The key replays the short entrance when the section changes. */}
        <div className="portal__content" key={pathname}>
          <div className="adm-page"><Outlet /></div>
        </div>
      </div>

      {more && (
        <div className="adm-sheet" onClick={() => setMore(false)}>
          <div className="adm-sheet__panel" role="dialog" aria-label="More" onClick={(e) => e.stopPropagation()}>
            <header><strong>More</strong><button type="button" onClick={() => setMore(false)} aria-label="Close"><X size={20} /></button></header>
            <nav>
              {rest.map(({ to, icon: Icon, label, count }) => (
                <NavLink key={to} to={to} end><Icon size={20} /><span>{label}</span><Count n={counts?.[count]} /></NavLink>
              ))}
              <button type="button" onClick={toggleTheme}><ThemeIcon size={20} /><span>{themeLabel}</span></button>
              <button type="button" onClick={signOut}><LogOut size={20} /><span>Log out</span></button>
            </nav>
          </div>
        </div>
      )}

      <nav className="portal__tabbar adm-tabbar" aria-label="Admin portal">
        {LINKS.filter((l) => TABS.includes(l.to)).map(({ to, icon: Icon, label, count }) => (
          <NavLink key={to} to={to} end><Icon size={20} /><span>{label}</span><Count n={counts?.[count]} /></NavLink>
        ))}
        <button type="button" className={rest.some((l) => l.to === pathname) ? 'active' : ''} onClick={() => setMore(!more)} aria-expanded={more}>
          <MoreHorizontal size={20} /><span>More</span><Count n={restCount} />
        </button>
      </nav>
    </div>
  );
};

export default AdminLayout;
