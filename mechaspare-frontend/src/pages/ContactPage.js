// src/pages/ContactPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { Phone, Mail, MessageCircle, Clock, LifeBuoy } from 'lucide-react';
import ContactForm from '../components/Support/ContactForm';
import { useSite } from '../stores/siteStore';
import './InfoPages.scss';

const ContactPage = () => {
  const SITE = useSite();
  return (
  <div className="contact">
    <header className="page-head">
      <h1>Contact us</h1>
      <p>Stuck on the road right now? The fastest way to get help is to request a mechanic. For anything else, send us a message.</p>
    </header>

    <div className="info-grid">
      <section>
        <h2 className="visually-title">Other ways to reach us</h2>
        <ul className="contact-lines">
          <li><span className="contact-lines__icon"><LifeBuoy size={20} /></span><div><strong>Help centre</strong><Link to="/support">Answers to common questions</Link></div></li>
          {SITE.supportPhone && <li><span className="contact-lines__icon"><Phone size={20} /></span><div><strong>Call</strong><a href={SITE.supportPhoneHref}>{SITE.supportPhone}</a></div></li>}
          {SITE.whatsappHref && <li><span className="contact-lines__icon"><MessageCircle size={20} /></span><div><strong>WhatsApp</strong><a href={SITE.whatsappHref} target="_blank" rel="noreferrer">Message us on WhatsApp</a></div></li>}
          {SITE.supportEmail && <li><span className="contact-lines__icon"><Mail size={20} /></span><div><strong>Email</strong><a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></div></li>}
          <li><span className="contact-lines__icon"><Clock size={20} /></span><div><strong>Support hours</strong><span>{SITE.hours}</span></div></li>
        </ul>
      </section>
      <section className="panel">
        <h2>Send a message</h2>
        <ContactForm />
      </section>
    </div>
  </div>
  );
};

export default ContactPage;
