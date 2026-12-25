// src/pages/SupportPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import ContactForm from '../components/Support/ContactForm';
import { useSite } from '../stores/siteStore';
import './InfoPages.scss';

const FAQ = [
  {
    group: 'Getting a mechanic',
    items: [
      ['How do I request a mechanic?', <>Open <Link to="/request-service">Get a mechanic</Link>, move the map so the pin is on your car, pick what’s wrong and enter your price. Nearby mechanics who are online see the request straight away.</>],
      ['How is the price decided?', 'You name the price you want to pay. Mechanics either accept it or offer their own price. You choose the offer you like, and that becomes the agreed price. If the mechanic finds that you need a part or more work, they send you the cost with a photo. It’s only added if you approve it.'],
      ['What if nobody replies?', 'Raise your offer from the request screen. Mechanics see the new price immediately. If nobody close by answers within two minutes, we also ask mechanics further away, up to 100 km. Requests stay open for two hours.'],
      ['What does “Best offer” mean?', 'When you have two or more offers, we mark the one with the best mix of price, arrival time and rating. You’re free to choose any of them.'],
      ['Can I cancel?', 'Yes, until the mechanic starts working on your car. Cancelling after the mechanic has set off counts as a late cancellation. After three in 30 days you can’t book for a day. It doesn’t count if they took more than an hour to come.'],
      ['What is the start code?', 'Four numbers on your screen once a mechanic is booked. Read them to the mechanic when they reach your car. Work can’t start without it, so you know the right person came.'],
      ['What if the same problem comes back?', 'Most repairs are guaranteed for a few days. Open the job in your history to see the date and ask for a free repair. Jump starts, check-ups, fuel and towing aren’t covered.'],
    ],
  },
  {
    group: 'Paying and safety',
    items: [
      ['When and how do I pay?', 'Only when the job is done. Pay the mechanic in cash, or by bank transfer and enter the reference in the app.'],
      ['Are mechanics checked?', 'Every mechanic is approved by our team before they can see requests. You can see each mechanic’s rating and completed jobs before you accept an offer.'],
      ['What does the emergency button do?', 'It’s on the job screen while a mechanic is booked. You can call Rescue 1122 or Police 15, message someone close to you with your location, and alert our team so we can call you. We aren’t an emergency service, so call 1122 or 15 first.'],
      ['A mechanic said I wasn’t there', 'Send us a message below. Our team checks each report before deciding, and we clear it if it was a mistake.'],
      ['Something went wrong with a job', 'Send us a message below with the job details. We’ll look into it and, where it’s fair, arrange a refund.'],
    ],
  },
  {
    group: 'Spare parts',
    items: [
      ['How long does delivery take?', 'Usually 1–3 days in major cities. The delivery fee is shown at checkout, and you can always pay in cash when your parts arrive.'],
      ['How do I know a part fits?', 'Use “Does it fit your car?” on the part’s page, or check the list of compatible cars underneath.'],
      ['Can I return a part?', 'Yes, within 7 days if it doesn’t fit and hasn’t been installed.'],
    ],
  },
];

const SupportPage = () => {
  const SITE = useSite();
  return (
  <div className="support">
    <header className="page-head">
      <h1>Help centre</h1>
      <p>Answers to common questions. Can’t find yours? Message us at the bottom of the page{SITE.supportPhone && ` or call ${SITE.supportPhone}`}.</p>
    </header>

    {FAQ.map(({ group, items }) => (
      <section key={group} className="faq-group">
        <h2>{group}</h2>
        <div className="faq">
          {items.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <div>{a}</div>
            </details>
          ))}
        </div>
      </section>
    ))}

    <section className="panel" style={{ marginTop: '2.5rem', maxWidth: 720 }}>
      <h2>Still need help?</h2>
      <ContactForm compact />
    </section>
  </div>
  );
};

export default SupportPage;
