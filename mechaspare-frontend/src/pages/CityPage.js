// src/pages/CityPage.js
// "Car mechanic in <city>" landing page. One per city in data/cities.js.

import React, { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { MapPin, Clock, HandCoins, ShieldCheck } from 'lucide-react';
import FaultArt from '../components/Cards/FaultArt';
import RoadSign from '../components/Cards/RoadSign';
import { CITIES, SERVICES, cityBySlug } from '../data/cities';
import { usePageMeta } from '../hooks/usePageMeta';
import '../components/Home/ProblemCards.scss';
import './CityPage.scss';
import { useT } from '../i18n';

// `t` gives the page's language; Google always gets the English.
const english = (text, vars = {}) => text.replace(/\{(\w+)\}/g, (m, k) => vars[k]);
const faqFor = (city, t = english) => [
  { q: t('How fast can a mechanic reach me in {city}?', { city: t(city.name) }), a: t('Most requests in {city} get their first offer within a few minutes. Each offer shows how far away the mechanic is and when they’ll arrive.', { city: t(city.name) }) },
  { q: 'How much does it cost?', a: 'You name the price you want to pay. Mechanics accept it or offer their own price, and you pick. Nothing is charged until the job is done.' },
  { q: 'Are the mechanics checked?', a: 'Every mechanic is approved by our team before they can see requests, and you can see each mechanic’s rating and finished jobs before you choose.' },
  { q: 'Can I pay online?', a: 'Pay in cash, by JazzCash or Easypaisa, or by card once the job is done.' },
];

const CityPage = () => {
  const t = useT();
  const { city: slug } = useParams();
  const city = cityBySlug(slug);

  usePageMeta(city && {
    title: `Car Mechanic in ${city.name} – at your car in minutes | MechaSpare`,
    desc: `Get a verified car mechanic to your location in ${city.name}: ${city.areas.slice(0, 5).join(', ')} and more. Flat tyres, batteries, breakdowns. Name your price.`,
  });

  // Structured data so search engines understand the service and FAQ.
  useEffect(() => {
    if (!city) return undefined;
    const el = document.createElement('script');
    el.type = 'application/ld+json';
    el.dataset.page = 'city';
    el.textContent = JSON.stringify([
      {
        '@context': 'https://schema.org',
        '@type': 'Service',
        serviceType: 'Mobile car mechanic',
        provider: { '@type': 'Organization', name: 'MechaSpare', url: window.location.origin },
        areaServed: { '@type': 'City', name: city.name, containedInPlace: { '@type': 'Country', name: 'Pakistan' } },
        offers: { '@type': 'Offer', priceCurrency: 'PKR', description: 'You name the price; mechanics accept or counter.' },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqFor(city).map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ]);
    document.head.appendChild(el);
    return () => el.remove();
  }, [city]);

  if (!city) return <Navigate to="/car-mechanic" replace />;

  return (
    <div className="city">
      <header className="city__hero">
        <p className="city__where"><MapPin size={16} /> {t(city.name)}</p>
        <h1>{t('Car mechanic in {name}, at your car in minutes', { name: t(city.name) })}</h1>
        <p className="city__lead">
          {t('Drop a pin, say what’s wrong and name your price. Verified mechanics near you in {name} send offers, you pick one, and you watch them arrive on the map.', { name: t(city.name) })}
        </p>
        <div className="city__actions">
          <Link to="/request-service" className="city__btn city__btn--primary">{t('Get a mechanic now')}</Link>
          <Link to="/spare-parts" className="city__btn city__btn--ghost">{t('Shop spare parts')}</Link>
        </div>
      </header>

      <section className="city__points" aria-label={t('Why MechaSpare')}>
        <div><Clock size={20} /><strong>{t('Offers in minutes')}</strong><span>{t('Nearby mechanics see your request straight away.')}</span></div>
        <div><HandCoins size={20} /><strong>{t('You set the price')}</strong><span>{t('Accept an offer or keep your own price.')}</span></div>
        <div><ShieldCheck size={20} /><strong>{t('Checked mechanics')}</strong><span>{t('Approved by our team, rated by drivers.')}</span></div>
      </section>

      <section className="city__section">
        <h2>{t('What mechanics in {name} fix on the spot', { name: t(city.name) })}</h2>
        <ul className="city__services">
          {SERVICES.map((s) => (
            <li key={s.name} data-fault={s.art} className="fault-host">
              <span className="city__art"><FaultArt id={s.art} /></span>
              <div><strong>{t(s.name)}</strong><span>{t(s.note)}</span></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="city__section">
        <h2>{t('Areas we cover in {name}', { name: t(city.name) })}</h2>
        <ul className="city__areas">
          {city.areas.map((a) => <li key={a}>{t(a)}</li>)}
        </ul>
        <p className="city__note">{t('Not listed? If you’re in {name}, request anyway: mechanics within 25 km see it.', { name: t(city.name) })}</p>
      </section>

      <section className="city__section">
        <h2>{t('Questions')}</h2>
        <div className="city__faq">
          {faqFor(city, t).map(({ q, a }) => (
            <details key={q}>
              <summary>{t(q)}</summary>
              <p>{t(a)}</p>
            </details>
          ))}
        </div>
      </section>

      <nav className="city__others" aria-label={t('Other cities')}>
        <h2>{t('Other cities')}</h2>
        <ul className="signs">{CITIES.filter((c) => c.slug !== city.slug).map((c) => <li key={c.slug}><RoadSign city={c} /></li>)}</ul>
      </nav>
    </div>
  );
};

export const CityIndexPage = () => {
  const t = useT();
  usePageMeta({ title: 'Car Mechanics Across Pakistan | MechaSpare', desc: `Get a car mechanic to your location in ${CITIES.map((c) => c.name).join(', ')}.` });
  return (
    <div className="city">
      <header className="city__hero">
        <h1>{t('Car mechanics across Pakistan')}</h1>
        <p className="city__lead">{t('Pick your city to see the areas and services covered, or request a mechanic straight away.')}</p>
        <div className="city__actions"><Link to="/request-service" className="city__btn city__btn--primary">{t('Get a mechanic now')}</Link></div>
      </header>
      <ul className="signs">{CITIES.map((c) => <li key={c.slug}><RoadSign city={c} /></li>)}</ul>
    </div>
  );
};

export default CityPage;
