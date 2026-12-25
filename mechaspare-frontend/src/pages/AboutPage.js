// src/pages/AboutPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { HandCoins, ShieldCheck, Navigation, Package } from 'lucide-react';
import Tilt from '../components/Motion/Tilt';
import Reveal from '../components/Motion/Reveal';
import './InfoPages.scss';
import { useT } from '../i18n';

const PRINCIPLES = [
  { icon: HandCoins, title: 'Fair prices, agreed first', text: 'You say what you want to pay, mechanics answer with their price, and nobody starts work until you both agree.' },
  { icon: ShieldCheck, title: 'Checked mechanics', text: 'Every mechanic is approved by our team before they can take jobs, and every job ends with a rating.' },
  { icon: Navigation, title: 'No guessing where help is', text: 'Once you book, you can see your mechanic on the map and message them until they arrive.' },
  { icon: Package, title: 'Parts without the hunt', text: 'Genuine parts for the cars people actually drive here, delivered to your door with cash on delivery.' },
];

const AboutPage = () => {
  const t = useT();
  return (
  <div className="about">
    <header className="page-head">
      <h1>{t('About MechaSpare')}</h1>
      <p>{t('We started MechaSpare because getting a car fixed in Pakistan shouldn’t mean calling around, haggling on the roadside, or waiting with no idea when help will come.')}</p>
    </header>

    <div className="info-grid">
      <div className="prose">
        <p>{t('Breakdowns happen at the worst times. A flat tyre on the motorway, a battery that dies in a parking lot, an engine light on the way to work. Finding a mechanic you can trust, at a price you think is fair, usually takes too long.')}</p>
        <p>{t('MechaSpare works like booking a ride. You drop a pin, say what’s wrong and name your price. Nearby mechanics who are online see the request and reply with an offer. You choose, they come to you, and you follow them on the map.')}</p>
        <p>{t('For mechanics, it’s steady work close to where they already are, at prices they set themselves.')}</p>
      </div>
      <div className="info-cards">
        {PRINCIPLES.map(({ icon: Icon, title, text }, i) => (
          <Reveal key={title} delay={i * 0.07}><Tilt className="info-card">
            <Icon size={26} />
            <h3>{t(title)}</h3>
            <p>{t(text)}</p>
          </Tilt></Reveal>
        ))}
      </div>
    </div>

    <Reveal className="info-band">
      <div>
        <h2>{t('Fix cars, get paid fairly')}</h2>
        <p>{t('Apply as a mechanic. Once we’ve checked your documents, go online when you’re free and choose the jobs you want.')}</p>
      </div>
      <Link to="/become-a-mechanic" className="info-cta">{t('Join as a mechanic')}</Link>
    </Reveal>
  </div>
);
};

export default AboutPage;
