// src/components/Layout/MechanicLayout.js

import React, { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { LayoutDashboard, Radar, BarChart2, Wallet, User, Star, LifeBuoy, LogOut, Sun, Moon } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { useMechanicStore } from '../../stores/mechanicStore';
import { useThemeStore } from '../../stores/themeStore';
import { LANGUAGES, useLanguageStore, useT } from '../../i18n';
import { useToast } from '../../contexts/ToastContext';
import LiveRequests from './LiveRequests';
import logo from '../../assets/images/logo.PNG';
import './MechanicLayout.scss';

const GROUPS = [
  { title: 'Work', links: [
    { to: '/mechanic/dashboard', icon: LayoutDashboard, label: 'Overview' },
    { to: '/mechanic/jobs', icon: Radar, label: 'Requests near you' },
  ] },
  { title: 'Money', links: [
    { to: '/mechanic/earnings', icon: BarChart2, label: 'Earnings' },
    { to: '/mechanic/payouts', icon: Wallet, label: 'Payouts' },
  ] },
  { title: 'You', links: [
    { to: '/mechanic/profile', icon: User, label: 'Profile' },
    { to: '/mechanic/reviews', icon: Star, label: 'Reviews' },
    { to: '/mechanic/support', icon: LifeBuoy, label: 'Support' },
  ] },
];
const MOBILE = ['/mechanic/dashboard', '/mechanic/jobs', '/mechanic/earnings', '/mechanic/profile'];

const TITLES = {
  '/mechanic/dashboard': 'Overview',
  '/mechanic/jobs': 'Requests near you',
  '/mechanic/earnings': 'Earnings',
  '/mechanic/payouts': 'Payouts',
  '/mechanic/profile': 'Profile',
  '/mechanic/reviews': 'Reviews',
  '/mechanic/support': 'Support',
  '/mechanic/onboarding': 'Getting started',
};

const MechanicLayout = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { online, loaded, load, setOnline } = useMechanicStore();
  const { theme, toggleTheme } = useThemeStore();
  const t = useT();
  const { lang, setLang } = useLanguageStore();
  const other = LANGUAGES.find((l) => l.id !== lang);

  useEffect(() => { load(); }, [load]);

  const title = TITLES[location.pathname] || (location.pathname.startsWith('/mechanic/job/') ? 'Current job' : 'Mechanic portal');

  const toggleOnline = async () => {
    try {
      await setOnline(!online);
      showToast(!online ? "You're online. Nearby requests will reach you." : "You're offline. You won't get new requests.", 'info');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const allLinks = GROUPS.flatMap((g) => g.links);

  return (
    <div className="portal">
      <aside className="portal__side">
        <Link to="/mechanic/dashboard" className="portal__brand">
          <img src={logo} alt="" width="32" height="32" />
          <span>{t('MechaSpare')}</span>
          <em>{t('Mechanic')}</em>
        </Link>
        <nav className="portal__nav" aria-label={t('Mechanic portal')}>
          {GROUPS.map((g) => (
            <div key={g.title} className="portal__group">
              <p>{t(g.title)}</p>
              {g.links.map(({ to, icon: Icon, label }) => (
                <NavLink key={to} to={to} end><Icon size={19} /> <span>{t(label)}</span></NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="portal__foot">
          <button type="button" onClick={toggleTheme}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />} <span>{theme === 'light' ? t('Dark theme') : t('Light theme')}</span></button>
          <button type="button" onClick={() => { logout(); navigate('/'); }}><LogOut size={18} /> <span>{t('Log out')}</span></button>
        </div>
      </aside>

      <div className="portal__main">
        <header className="portal__top">
          <h1>{t(title)}</h1>
          <div className="portal__top-right">
            <button type="button" className="portal__lang" lang={other.id} onClick={() => setLang(other.id)} aria-label={other.id === 'ur' ? t('اردو میں دیکھیں (Urdu)') : t('View in English')}>{other.id === 'ur' ? 'اردو' : t('EN')}</button>
            <button
              type="button"
              className={`portal__online ${online ? 'is-on' : ''}`}
              onClick={toggleOnline}
              disabled={!loaded}
              aria-pressed={online}
            >
              <span className="portal__dot" /> {online ? t('Online') : t('Offline')}
            </button>
            <span className="portal__avatar" title={user?.name}>{user?.name?.charAt(0) || 'M'}</span>
          </div>
        </header>
        <main className="portal__content">
          <Outlet />
        </main>
      </div>

      <LiveRequests />

      <nav className="portal__tabbar" aria-label={t('Mechanic portal')}>
        {allLinks.filter((l) => MOBILE.includes(l.to)).map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end><Icon size={20} /><span>{t(label.split(' ')[0])}</span></NavLink>
        ))}
      </nav>
    </div>
  );
};

export default MechanicLayout;
