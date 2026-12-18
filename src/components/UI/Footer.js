// src/components/UI/Footer.js

import React from 'react';
import { Link } from 'react-router-dom';
import { Facebook, Twitter, Instagram, Linkedin } from 'lucide-react';
import logo from '../../assets/images/logo.PNG';
import Button from './Button';
import { useToast } from '../../contexts/ToastContext';
import './Footer.scss'; // We will update Footer.scss

const Footer = () => {
  const { showToast } = useToast();
  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-top">
          <div className="footer-brand-column">
            <Link to="/" className="footer-brand">
              <img src={logo} alt="MechaSpare Logo" className="footer-logo" loading="lazy" decoding="async" />
              <span className="brand-name">MechaSpare</span>
            </Link>
            <p className="footer-tagline">
              Your trusted partner on the road. Fast, reliable, and always ready to help.
            </p>
            <div className="social-icons">
              <a href="#" aria-label="Facebook"><Facebook /></a>
              <a href="#" aria-label="Twitter"><Twitter /></a>
              <a href="#" aria-label="Instagram"><Instagram /></a>
              <a href="#" aria-label="LinkedIn"><Linkedin /></a>
            </div>
          </div>

          <div className="footer-links-column">
            <h4>Quick Links</h4>
            <ul>
              <li><Link to="/request-service">Request a Mechanic</Link></li>
              <li><Link to="/spare-parts">Shop Spare Parts</Link></li>
              <li><Link to="/download-app">Download The App</Link></li>
              <li><Link to="/support">Support & FAQ</Link></li>
              <li><Link to="/auth">Become a Partner</Link></li>
            </ul>
          </div>

          <div className="footer-links-column">
            <h4>Company</h4>
            <ul>
              <li><Link to="/">Home</Link></li>
              <li><Link to="/about">About Us</Link></li>
              <li><Link to="/careers">Careers</Link></li>
              <li><Link to="/privacy">Privacy Policy</Link></li>
              <li><Link to="/terms">Terms of Service</Link></li>
            </ul>
          </div>

          <div className="footer-newsletter-column">
            <h4>Stay Connected</h4>
            <p>Get updates, special offers, and road safety tips delivered to your inbox.</p>
            <form className="newsletter-form" onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.querySelector('.newsletter-input');
              const email = input?.value?.trim();
              if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
                showToast('Please enter a valid email address', 'error');
                return;
              }
              showToast('Subscribed successfully!', 'success');
              input.value = '';
            }}>
              <input 
                type="email" 
                placeholder="Enter your email" 
                className="newsletter-input"
              />
              <Button type="submit" variant="primary">Subscribe</Button>
            </form>
          </div>
        </div>

        <div className="footer-bottom">
          <p>&copy; {new Date().getFullYear()} MechaSpare. All Rights Reserved. A worldwide service dedicated to keeping you moving.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
