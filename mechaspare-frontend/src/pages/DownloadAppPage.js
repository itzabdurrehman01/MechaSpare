// src/pages/DownloadAppPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { Download, Share, Smartphone } from 'lucide-react';
import { SITE } from '../config/site';
import './InfoPages.scss';

const DownloadAppPage = () => (
  <div className="download">
    <header className="page-head">
      <h1>MechaSpare on your phone</h1>
      <p>The Android app is ready to download. On iPhone, add the website to your home screen and use it like an app.</p>
    </header>

    <div className="info-band">
      <div>
        <h2>Get the Android app</h2>
        <p>Request a mechanic, follow them on the map, chat, pay and shop for parts.</p>
      </div>
      <a href={SITE.androidApp} className="info-cta"><Download size={20} aria-hidden="true" /> Download for Android</a>
    </div>

    <div className="info-cards">
      <div className="info-card">
        <Smartphone size={26} />
        <h3>Installing on Android</h3>
        <p>Open the downloaded file and tap <strong>Install</strong>. The app isn’t on Google Play yet, so your phone may first ask you to allow installs from your browser.</p>
      </div>
      <div className="info-card">
        <Share size={26} />
        <h3>On iPhone (Safari)</h3>
        <p>Open this site, tap the Share button, then <strong>Add to Home Screen</strong>.</p>
      </div>
    </div>

    <p>Need help right now? You don’t need the app. <Link to="/request-service">Request a mechanic</Link></p>
  </div>
);

export default DownloadAppPage;
