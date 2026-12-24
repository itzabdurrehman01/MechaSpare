// src/components/Cards/RoadSign.js
// City link drawn like a motorway sign, name in English and Urdu.
import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

const RoadSign = ({ city }) => (
  <Link to={`/car-mechanic/${city.slug}`} className="road-sign">
    <span className="road-sign__row"><strong>{city.name}</strong><ArrowUpRight size={24} strokeWidth={3} aria-hidden="true" /></span>
    <span className="road-sign__ur" lang="ur" dir="rtl">{city.ur}</span>
    <span className="road-sign__areas">{city.areas.slice(0, 3).join(', ')}</span>
  </Link>
);

export const AllCitiesSign = ({ label, note }) => (
  <Link to="/car-mechanic" className="road-sign road-sign--all">
    <span className="road-sign__row"><strong>{label}</strong><ArrowUpRight size={24} strokeWidth={3} aria-hidden="true" /></span>
    <span className="road-sign__areas">{note}</span>
  </Link>
);

export default RoadSign;
