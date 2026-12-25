// src/pages/DownloadAppPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { Download, Share, Smartphone } from 'lucide-react';
import { SITE } from '../config/site';
import './InfoPages.scss';
import { useT } from '../i18n';

const DownloadAppPage = () => {
  const t = useT();
  return (
  <div className="download">
    <header className="page-head">
      <h1>{t('MechaSpare on your phone')}</h1>
      <p>{t('The Android app is ready to download. On iPhone, add the website to your home screen and use it like an app.')}</p>
    </header>

    <div className="info-band">
      <div>
        <h2>{t('Get the Android app')}</h2>
        <p>{t('Request a mechanic, follow them on the map, chat, pay and shop for parts.')}</p>
      </div>
      <a href={SITE.androidApp} className="info-cta"><Download size={20} aria-hidden="true" />{' '}{t('Download for Android')}</a>
    </div>

    <div className="info-cards">
      <div className="info-card">
        <Smartphone size={26} />
        <h3>{t('Installing on Android')}</h3>
        <p>{t('Open the downloaded file and tap “Install”. The app isn’t on Google Play yet, so your phone may first ask you to allow installs from your browser.')}</p>
      </div>
      <div className="info-card">
        <Share size={26} />
        <h3>{t('On iPhone (Safari)')}</h3>
        <p>{t('Open this site, tap the Share button, then')}{' '}<strong>{t('Add to Home Screen')}</strong>.</p>
      </div>
    </div>

    <p>{t('Need help right now? You don’t need the app.')}{' '}<Link to="/request-service">{t('Request a mechanic')}</Link></p>
  </div>
);
};

export default DownloadAppPage;
