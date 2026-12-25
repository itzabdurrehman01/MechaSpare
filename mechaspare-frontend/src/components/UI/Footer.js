// src/components/UI/Footer.js

import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MapPin, Clock, MessageCircle } from 'lucide-react';
import logo from '../../assets/images/logo.PNG';
import { useSite } from '../../stores/siteStore';
import './Footer.scss';
import { useT } from '../../i18n';

const COLUMNS = [
  {
    title: 'Get help',
    links: [
      ['/request-service', 'Request a mechanic'],
      ['/smart-diagnostics', 'Check a symptom'],
      ['/history', 'Your services and orders'],
      ['/support', 'Help centre'],
    ],
  },
  {
    title: 'Shop',
    links: [
      ['/spare-parts', 'All spare parts'],
      ['/cart', 'Your cart'],
      ['/profile/wishlist', 'Saved parts'],
    ],
  },
  {
    title: 'Cities',
    links: [
      ['/car-mechanic/islamabad', 'Islamabad'],
      ['/car-mechanic/rawalpindi', 'Rawalpindi'],
      ['/car-mechanic/lahore', 'Lahore'],
      ['/car-mechanic/karachi', 'Karachi'],
      ['/car-mechanic', 'All cities'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['/about', 'About MechaSpare'],
      ['/become-a-mechanic', 'Join as a mechanic'],
      ['/careers', 'Careers'],
      ['/contact', 'Contact'],
    ],
  },
];

const Footer = () => {
  const t = useT();
  const SITE = useSite();
  return (
  <footer className="site-footer">
    <div className="hazard-band" role="presentation" />
    <div className="site-footer__inner">
      <div className="site-footer__brand">
        <Link to="/" className="site-footer__logo">
          <img src={logo} alt="" width="34" height="34" loading="lazy" decoding="async" />
          <span>{t('MechaSpare')}</span>
        </Link>
        <p>{t('Mechanics who come to you, and spare parts delivered across Pakistan.')}</p>
        <ul className="site-footer__contact">
          {SITE.supportPhone && <li><Phone size={16} /> <a href={SITE.supportPhoneHref} dir="ltr">{SITE.supportPhone}</a></li>}
          {SITE.supportEmail && <li><Mail size={16} /> <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></li>}
          {!SITE.supportPhone && !SITE.supportEmail && <li><MessageCircle size={16} /> <Link to="/support">{t('Help centre')}</Link></li>}
          <li><Clock size={16} /> {t(SITE.hours)}</li>
          <li><MapPin size={16} /> {t(SITE.city)}</li>
        </ul>
      </div>

      {COLUMNS.map((col) => (
        <nav key={col.title} className="site-footer__col" aria-label={t(col.title)}>
          <h2>{t(col.title)}</h2>
          <ul>
            {col.links.map(([to, label]) => <li key={to}><Link to={to}>{t(label)}</Link></li>)}
          </ul>
        </nav>
      ))}
    </div>

    <div className="site-footer__bottom">
      <span>{t('© {x} MechaSpare', { x: new Date().getFullYear() })}</span>
      <nav aria-label={t('Legal')}>
        <Link to="/privacy">{t('Privacy')}</Link>
        <Link to="/terms">{t('Terms')}</Link>
        <Link to="/cookie-policy">{t('Cookies')}</Link>
      </nav>
    </div>
  </footer>
  );
};

export default Footer;
