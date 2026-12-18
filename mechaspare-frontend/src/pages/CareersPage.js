// src/pages/CareersPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { Code2, Headset, Wrench } from 'lucide-react';
import Tilt from '../components/Motion/Tilt';
import Reveal from '../components/Motion/Reveal';
import './InfoPages.scss';

const TEAMS = [
  { icon: Code2, title: 'Product and engineering', text: 'Build the booking, maps and payments that drivers and mechanics rely on every day.' },
  { icon: Headset, title: 'Customer support', text: 'Help drivers and mechanics when a job doesn’t go to plan, by phone, chat and email.' },
  { icon: Wrench, title: 'Mechanic partnerships', text: 'Meet workshops and independent mechanics, check their work and get them set up.' },
];

const CareersPage = () => (
  <div className="careers">
    <header className="page-head">
      <h1>Careers</h1>
      <p>We’re a small team building roadside help that’s fair to drivers and to mechanics.</p>
    </header>

    <div className="info-cards">
      {TEAMS.map(({ icon: Icon, title, text }, i) => (
        <Reveal key={title} delay={i * 0.07}><Tilt className="info-card">
          <Icon size={26} />
          <h3>{title}</h3>
          <p>{text}</p>
        </Tilt></Reveal>
      ))}
    </div>

    <Reveal className="info-band">
      <div>
        <h2>No open roles listed right now</h2>
        <p>If you’d like to work with us anyway, tell us about yourself and the kind of work you do.</p>
      </div>
      <Link to="/contact" className="info-cta">Get in touch</Link>
    </Reveal>
  </div>
);

export default CareersPage;
