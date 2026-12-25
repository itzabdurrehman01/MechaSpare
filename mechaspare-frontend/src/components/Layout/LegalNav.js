// src/components/Layout/LegalNav.js
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useLanguageStore, useT } from '../../i18n';

const LegalNav = () => {
  const t = useT();
  const urdu = useLanguageStore((s) => s.lang === 'ur');
  return (
  <nav className="legal-nav" aria-label={t('Policies')}>
    <NavLink to="/privacy">{t('Privacy policy')}</NavLink>
    <NavLink to="/terms">{t('Terms of service')}</NavLink>
    <NavLink to="/cookie-policy">{t('Cookie policy')}</NavLink>
    {urdu && <p className="legal-nav__note">{t('This page is in English. Send us a message from the Help page if anything isn’t clear.')}</p>}
  </nav>
);
};

export default LegalNav;
