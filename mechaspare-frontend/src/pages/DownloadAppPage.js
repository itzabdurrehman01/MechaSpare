// src/pages/DownloadAppPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, Share, PlusSquare } from 'lucide-react';
import './InfoPages.scss';

const DownloadAppPage = () => (
  <div className="download">
    <header className="page-head">
      <h1>MechaSpare on your phone</h1>
      <p>Our Android and iPhone apps aren’t out yet. Until then, the website works on any phone and can sit on your home screen like an app.</p>
    </header>

    <div className="info-cards">
      <div className="info-card">
        <Smartphone size={26} />
        <h3>On Android (Chrome)</h3>
        <p>Open this site, tap the ⋮ menu, then <strong>Add to Home screen</strong>.</p>
      </div>
      <div className="info-card">
        <Share size={26} />
        <h3>On iPhone (Safari)</h3>
        <p>Open this site, tap the Share button, then <strong>Add to Home Screen</strong>.</p>
      </div>
      <div className="info-card">
        <PlusSquare size={26} />
        <h3>Everything works</h3>
        <p>Request a mechanic, track them live, chat, pay and shop for parts, all from the browser.</p>
      </div>
    </div>

    <div className="info-band">
      <div>
        <h2>Need help right now?</h2>
        <p>You don’t need an app to get a mechanic to you.</p>
      </div>
      <Link to="/request-service" className="info-cta">Request a mechanic</Link>
    </div>
  </div>
);

export default DownloadAppPage;
