// src/pages/CookiePolicyPage.js

import React from 'react';
import { Link } from 'react-router-dom';
import LegalNav from '../components/Layout/LegalNav';
import './LegalPages.scss';

const CookiePolicyPage = () => (
  <div className="legal-page">
    <div className="page-header">
      <h1>Cookie Policy</h1>
      <p>How MechaSpare stores small pieces of data in your browser.</p>
    </div>

    <LegalNav />

            <div className="legal-content">
      <section>
        <h2>What we store</h2>
        <p>MechaSpare keeps a few items in your browser's local storage so the site works as you'd expect:</p>
        <ul>
          <li><strong>Sign-in token:</strong> keeps you logged in between visits. It's removed when you log out.</li>
          <li><strong>Your account details:</strong> your name and role, so pages load without asking the server again.</li>
          <li><strong>Theme:</strong> whether you chose the light or dark look.</li>
          <li><strong>Cookie choice:</strong> remembers that you've answered the privacy banner.</li>
          <li><strong>Guest cart and wishlist:</strong> parts you saved before signing in. They move to your account when you log in.</li>
        </ul>
      </section>

      <section>
        <h2>What we don't store</h2>
        <p>We don't use advertising or cross-site tracking cookies, and we don't sell browsing data.</p>
      </section>

      <section>
        <h2>Clearing your data</h2>
        <p>
          Logging out removes your sign-in token. To remove everything, clear this site's data in your browser settings.
          For how we handle your account information, see the <Link to="/privacy">Privacy Policy</Link>.
        </p>
      </section>
    </div>
  </div>
);

export default CookiePolicyPage;
