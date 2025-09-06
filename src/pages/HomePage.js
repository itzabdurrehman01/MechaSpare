// src/pages/HomePage.js

import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Apple, Smartphone } from 'lucide-react';
import {
  MapPin,
  CreditCard,
  ShieldCheck,
  Star,
  Search,
  Car,
  PhoneCall,
} from "lucide-react";
import Button from "../components/UI/Button";
import "./HomePage.scss";

// --- Step 1: Import your background images ---
import bg1 from "../assets/images/hero/1.jpeg";
import bg2 from "../assets/images/hero/2.jpeg";
import bg3 from "../assets/images/hero/3.jpeg";
import bg4 from "../assets/images/hero/4.jpeg";
import bg5 from "../assets/images/hero/5.jpeg";
import bg6 from "../assets/images/hero/6.jpeg";
import bg7 from "../assets/images/hero/7.jpeg";

const heroImages = [bg1, bg2, bg3, bg4, bg5, bg6, bg7];

const HomePage = () => {
  // --- Step 2: Set up state to track the current image ---
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // --- Step 3: Use an effect to create a timer that changes the image ---
  useEffect(() => {
    const timer = setInterval(() => {
      // Move to the next image, looping back to the start
      setCurrentImageIndex((prevIndex) => (prevIndex + 1) % heroImages.length);
    }, 5000); // Change image every 5 seconds

    // Clean up the timer when the component is unmounted
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="home-page">
      {/* The rest of your sections will now be rendered below the hero */}

      {/* --- Step 4: Update the Hero Section JSX --- */}
      <section className="hero-section">
        <div className="hero-backgrounds">
          {heroImages.map((image, index) => (
            <div
              key={index}
              className={`hero-bg ${
                index === currentImageIndex ? "active" : ""
              }`}
              style={{ backgroundImage: `url(${image})` }}
            />
          ))}
        </div>
        <div className="hero-overlay"></div>
        <motion.div
          className="hero-content"
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1 }}
        >
          <h1>
            Reliable Roadside Help & Spare Parts <br /> <span>Anywhere, Anytime</span>
          </h1>
          <p>
            Don’t let breakdowns slow you down. Find a trusted mechanic or spare part
            in just a few taps — 24/7 support across your city.
          </p>

          <div className="search-bar">
            <input type="text" placeholder="Search mechanics or spare parts..." />
            <Button variant="primary" size="large">
              <Search size={18} /> Search
            </Button>
          </div>
          <div className="hero-app-download">
            <p>Or download our mobile app for a better experience</p>
            <div className="app-buttons">
              <Link to="/download-app">
                <Button variant="special" leftIcon={<Apple size={20}/>}>
                  App Store
                </Button>
              </Link>
              <Link to="/download-app">
                <Button variant="special" leftIcon={<Smartphone size={20}/>}>
                  Play Store
                </Button>
              </Link>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ... All your other sections (Features, How It Works, etc.) remain unchanged ... */}
      <section className="features-section">
        <h2>Why Choose MechaLink?</h2>
        <div className="features-grid">
          <motion.div whileHover={{ scale: 1.05 }} className="feature-item">
            <MapPin className="feature-icon icon-blue" />
            <h3>Find Nearby</h3>
            <p>Locate verified mechanics & shops closest to you instantly.</p>
          </motion.div>
          <motion.div whileHover={{ scale: 1.05 }} className="feature-item">
            <CreditCard className="feature-icon icon-orange" />
            <h3>Upfront Pricing</h3>
            <p>Get clear estimates before you book. No hidden surprises.</p>
          </motion.div>
          <motion.div whileHover={{ scale: 1.05 }} className="feature-item">
            <ShieldCheck className="feature-icon icon-green" />
            <h3>Trusted Experts</h3>
            <p>All mechanics are vetted for skills, reliability, and experience.</p>
          </motion.div>
          <motion.div whileHover={{ scale: 1.05 }} className="feature-item">
            <Star className="feature-icon icon-purple" />
            <h3>Customer Rated</h3>
            <p>Browse reviews & ratings from real drivers like you.</p>
          </motion.div>
        </div>
      </section>

      <section className="how-it-works">
        <h2>How It Works</h2>
        <div className="steps">
          <motion.div className="step" whileHover={{ scale: 1.05 }}>
            <Car className="step-icon" />
            <h3>Step 1</h3>
            <p>Enter your location & issue or spare part needed.</p>
          </motion.div>
          <motion.div className="step" whileHover={{ scale: 1.05 }}>
            <Search className="step-icon" />
            <h3>Step 2</h3>
            <p>Compare mechanics & part shops instantly.</p>
          </motion.div>
          <motion.div className="step" whileHover={{ scale: 1.05 }}>
            <PhoneCall className="step-icon" />
            <h3>Step 3</h3>
            <p>Book & get real-time tracking until help arrives.</p>
          </motion.div>
        </div>
      </section>

      <section className="testimonials">
        <h2>What Our Customers Say</h2>
        <div className="testimonial-cards">
          <motion.div className="testimonial" whileHover={{ scale: 1.05 }}>
            <p>"I was stranded at midnight and MechaLink found me a mechanic in 10 minutes!"</p>
            <span>- Ali Khan</span>
          </motion.div>
          <motion.div className="testimonial" whileHover={{ scale: 1.05 }}>
            <p>"Affordable spare parts with quick delivery. Highly recommended!"</p>
            <span>- Sarah Ahmed</span>
          </motion.div>
          <motion.div className="testimonial" whileHover={{ scale: 1.05 }}>
            <p>"Super easy to use. Transparent pricing and reliable mechanics every time."</p>
            <span>- Usman Raza</span>
          </motion.div>
        </div>
      </section>

      <section className="cta">
        <h2>Need Help Right Now?</h2>
        <p>Connect with the nearest mechanic instantly or order spare parts online.</p>
        <Link to="/request-service">
          <Button variant="primary" size="large">Get Help Now</Button>
        </Link>
      </section>
    </div>
  );
};

export default HomePage;