// src/pages/mechanic/MechanicOnboardingPage.js
// Approved mechanics only (applying happens on /become-a-mechanic): next step, and
// a place to replace a document our team has asked for again.
import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useT } from '../../i18n';
import IdDocuments from '../../components/Mechanic/IdDocuments';
import './MechanicOnboardingPage.scss';

const MechanicOnboardingPage = () => {
  const t = useT();
  return (
  <div className="onboard">
    <div className="onboard__card">
      <CheckCircle2 size={48} className="onboard__icon is-ok" />
      <h2>{t('You’re approved')}</h2>
      <p>{t('Go online and nearby requests will start arriving.')}</p>
      <Link to="/mechanic/jobs" className="req__accept onboard__cta">{t('See requests near you')}</Link>
      <IdDocuments />
    </div>
  </div>
  );
};

export default MechanicOnboardingPage;
