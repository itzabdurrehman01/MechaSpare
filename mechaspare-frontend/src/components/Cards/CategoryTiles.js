// src/components/Cards/CategoryTiles.js
// Shop by category, each tile showing a real part from it. Links on the home
// page; toggle buttons (onPick) on the shop page.
import React from 'react';
import { Link } from 'react-router-dom';
import { CarFront } from 'lucide-react';
import { useT } from '../../i18n';
import './CategoryTiles.scss';

const art = (slug) => `/images/parts/${slug}.svg`;
const CATEGORIES = [
  ['Engine', 'engine-oil-filter'], ['Brakes', 'brake-pads-front'], ['Electrical', 'car-battery-12v-55ah'],
  ['Tyres', 'tubeless-tyre-17570-r13'], ['Suspension', 'front-shock-absorber-pair'], ['Transmission', 'clutch-plate-kit'],
  ['Interior', 'cabin-air-filter'], ['Exterior', 'wiper-blades-pair'],
  ['Body', null], // no part drawing yet
];

const CategoryTiles = ({ active, onPick }) => {
  const t = useT();
  return (
    <ul className="cat-tiles">
      {CATEGORIES.map(([cat, slug]) => {
        const inner = (
          <>
            <span className="cat-tile__bay bay">{slug ? <img src={art(slug)} alt="" loading="lazy" decoding="async" /> : <CarFront className="cat-tile__icon" strokeWidth={1.4} aria-hidden="true" />}</span>
            <span className="cat-tile__name">{t(cat)}</span>
          </>
        );
        return (
          <li key={cat} data-cat={cat}>
            {onPick
              ? <button type="button" className={`cat-tile ${active === cat ? 'is-on' : ''}`} aria-pressed={active === cat} onClick={() => onPick(active === cat ? '' : cat)}>{inner}</button>
              : <Link className="cat-tile" to={`/spare-parts?category=${cat}`}>{inner}</Link>}
          </li>
        );
      })}
    </ul>
  );
};

export default CategoryTiles;
