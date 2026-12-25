// src/pages/mechanic/MechanicSupportPage.js
import React from 'react';
import { Phone } from 'lucide-react';
import ContactForm from '../../components/Support/ContactForm';
import { useT } from '../../i18n';
import { useSite } from '../../stores/siteStore';
import './MechanicFormPages.scss';

const MechanicSupportPage = () => {
  const SITE = useSite();
  const t = useT();
  return (
  <div className="mechanic-form-page">
    <div className="widget">
      <h3>{t('Message support')}</h3>
      <p className="mform__lead">{t('Problem with a job, a customer or a payout? Tell us what happened and include the job details.')}{SITE.supportPhone && <> {t('For anything urgent, call')} <a href={SITE.supportPhoneHref}><Phone size={14} /> {SITE.supportPhone}</a>.</>}</p>
      <ContactForm defaultCategory="service" compact />
    </div>
  </div>
  );
};

export default MechanicSupportPage;
