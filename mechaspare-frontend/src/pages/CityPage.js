// src/pages/CityPage.js
// "Car mechanic in <city>" landing page. One per city in data/cities.js.

import React, { useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { MapPin, Clock, HandCoins, ShieldCheck, Wrench } from 'lucide-react';
import { CITIES, SERVICES, cityBySlug } from '../data/cities';
import { usePageMeta } from '../hooks/usePageMeta';
import './CityPage.scss';

const faqFor = (city) => [
  { q: `How fast can a mechanic reach me in ${city.name}?`, a: `Most requests in ${city.name} get their first offer within a few minutes. Each offer shows how far away the mechanic is and when they’ll arrive.` },
  { q: 'How much does it cost?', a: 'You name the price you want to pay. Mechanics accept it or offer their own price, and you pick. Nothing is charged until the job is done.' },
  { q: 'Are the mechanics checked?', a: 'Every mechanic is approved by our team before they can see requests, and you can see each mechanic’s rating and finished jobs before you choose.' },
  { q: 'Can I pay online?', a: 'Pay in cash, by JazzCash or Easypaisa, or by card once the job is done.' },
];

const CityPage = () => {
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
        <p className="city__where"><MapPin size={16} /> {city.name}</p>
        <h1>Car mechanic in {city.name}, at your car in minutes</h1>
        <p className="city__lead">
          Drop a pin, say what’s wrong and name your price. Verified mechanics near you in {city.name} send offers, you pick one, and you watch them arrive on the map.
        </p>
        <div className="city__actions">
          <Link to="/request-service" className="city__btn city__btn--primary">Get a mechanic now</Link>
          <Link to="/spare-parts" className="city__btn city__btn--ghost">Shop spare parts</Link>
        </div>
      </header>

      <section className="city__points" aria-label="Why MechaSpare">
        <div><Clock size={20} /><strong>Offers in minutes</strong><span>Nearby mechanics see your request straight away.</span></div>
        <div><HandCoins size={20} /><strong>You set the price</strong><span>Accept an offer or keep your own price.</span></div>
        <div><ShieldCheck size={20} /><strong>Checked mechanics</strong><span>Approved by our team, rated by drivers.</span></div>
      </section>

      <section className="city__section">
        <h2>What mechanics in {city.name} fix on the spot</h2>
        <ul className="city__services">
          {SERVICES.map((s) => (
            <li key={s.name}>
              <Wrench size={18} />
              <div><strong>{s.name}</strong><span>{s.note}</span></div>
            </li>
          ))}
        </ul>
      </section>

      <section className="city__section">
        <h2>Areas we cover in {city.name}</h2>
        <ul className="city__areas">
          {city.areas.map((a) => <li key={a}>{a}</li>)}
        </ul>
        <p className="city__note">Not listed? If you’re in {city.name}, request anyway: mechanics within 25 km see it.</p>
      </section>

      <section className="city__section">
        <h2>Questions</h2>
        <div className="city__faq">
          {faqFor(city).map(({ q, a }) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <nav className="city__others" aria-label="Other cities">
        <h2>Other cities</h2>
        <ul>
          {CITIES.filter((c) => c.slug !== city.slug).map((c) => (
            <li key={c.slug}><Link to={`/car-mechanic/${c.slug}`}>Car mechanic in {c.name}</Link></li>
          ))}
        </ul>
      </nav>
    </div>
  );
};

export const CityIndexPage = () => {
  usePageMeta({ title: 'Car Mechanics Across Pakistan | MechaSpare', desc: `Get a car mechanic to your location in ${CITIES.map((c) => c.name).join(', ')}.` });
  return (
    <div className="city">
      <header className="city__hero">
        <h1>Car mechanics across Pakistan</h1>
        <p className="city__lead">Pick your city to see the areas and services covered, or request a mechanic straight away.</p>
        <div className="city__actions"><Link to="/request-service" className="city__btn city__btn--primary">Get a mechanic now</Link></div>
      </header>
      <ul className="city__grid">
        {CITIES.map((c) => (
          <li key={c.slug}>
            <Link to={`/car-mechanic/${c.slug}`}>
              <strong>{c.name}</strong>
              <span>{c.areas.slice(0, 4).join(' • ')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default CityPage;
