// src/components/Layout/LegalNav.js
import React from 'react';
import { NavLink } from 'react-router-dom';

const LegalNav = () => (
  <nav className="legal-nav" aria-label="Policies">
    <NavLink to="/privacy">Privacy policy</NavLink>
    <NavLink to="/terms">Terms of service</NavLink>
    <NavLink to="/cookie-policy">Cookie policy</NavLink>
  </nav>
);

export default LegalNav;
