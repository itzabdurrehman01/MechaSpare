// src/pages/HomePage.js

import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion, useScroll, useTransform } from "framer-motion";
import { Apple, Smartphone, ArrowRight, Sparkles } from 'lucide-react';
import {
  MapPin,
  CreditCard,
  ShieldCheck,
  Star,
  Search,
  Car,
  PhoneCall,
  Zap,
  Clock,
  Users,
} from "lucide-react";
import Button from "../components/UI/Button";
import "./HomePage.scss";

// Import background images
import bg1 from "../assets/images/hero/1.jpeg";
import bg2 from "../assets/images/hero/2.jpeg";
import bg3 from "../assets/images/hero/3.jpeg";
import bg4 from "../assets/images/hero/4.jpeg";
import bg5 from "../assets/images/hero/5.jpeg";
import bg6 from "../assets/images/hero/6.jpeg";
import bg7 from "../assets/images/hero/7.jpeg";

const heroImages = [bg1, bg2, bg3, bg4, bg5, bg6, bg7];

const HomePage = () => {
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const { scrollY } = useScroll();
  const heroOpacity = useTransform(scrollY, [0, 300], [1, 0]);
  const heroScale = useTransform(scrollY, [0, 300], [1, 0.95]);
  const heroY = useTransform(scrollY, [0, 500], [0, 150]); // Parallax effect for hero text

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentImageIndex((prevIndex) => (prevIndex + 1) % heroImages.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.6,
        ease: "easeOut"
      }
    }
  };

  const features = [
    {
      icon: MapPin,
      title: "Find Nearby",
      description: "Locate verified mechanics & shops closest to you instantly.",
      color: "blue",
      delay: 0.1
    },
    {
      icon: CreditCard,
      title: "Upfront Pricing",
      description: "Get clear estimates before you book. No hidden surprises.",
      color: "orange",
      delay: 0.2
    },
    {
      icon: ShieldCheck,
      title: "Trusted Experts",
      description: "All mechanics are vetted for skills, reliability, and experience.",
      color: "green",
      delay: 0.3
    },
    {
      icon: Star,
      title: "Customer Rated",
      description: "Browse reviews & ratings from real drivers like you.",
      color: "purple",
      delay: 0.4
    }
  ];

  const steps = [
    {
      icon: Car,
      number: "01",
      title: "Enter Details",
      description: "Enter your location & issue or spare part needed.",
      delay: 0.1
    },
    {
      icon: Search,
      number: "02",
      title: "Compare Options",
      description: "Compare mechanics & part shops instantly.",
      delay: 0.2
    },
    {
      icon: PhoneCall,
      number: "03",
      title: "Get Help",
      description: "Book & get real-time tracking until help arrives.",
      delay: 0.3
    }
  ];

  const testimonials = [
    {
      text: "I was stranded at midnight and MechaSpare found me a mechanic in 10 minutes!",
      author: "Ali Khan",
      role: "Customer"
    },
    {
      text: "Affordable spare parts with quick delivery. Highly recommended!",
      author: "Sarah Ahmed",
      role: "Customer"
    },
    {
      text: "Super easy to use. Transparent pricing and reliable mechanics every time.",
      author: "Usman Raza",
      role: "Customer"
    }
  ];

  return (
    <div className="home-page">
      {/* Hero Section with Parallax */}
      <motion.section 
        className="hero-section"
        style={{ opacity: heroOpacity, scale: heroScale }}
      >
        <div className="hero-backgrounds">
          {heroImages.map((image, index) => (
            <motion.div
              key={index}
              className={`hero-bg ${index === currentImageIndex ? "active" : ""}`}
              style={{ backgroundImage: `url(${image})` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: index === currentImageIndex ? 1 : 0 }}
              transition={{ duration: 1.5 }}
            />
          ))}
        </div>
        <div className="hero-overlay"></div>
        <motion.div
          className="hero-content"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          style={{ y: heroY }}
        >
          <motion.div variants={itemVariants} className="hero-badge">
            <Sparkles size={16} />
            <span>Trusted by 10,000+ Drivers</span>
          </motion.div>
          
          <motion.h1 variants={itemVariants}>
            Reliable Roadside Help & Spare Parts
            <br />
            <span className="gradient-text">Anywhere, Anytime</span>
          </motion.h1>
          
          <motion.p variants={itemVariants}>
            Don't let breakdowns slow you down. Find a trusted mechanic or spare part
            in just a few taps — 24/7 support across your city.
          </motion.p>

          <motion.div 
            className="search-bar"
            variants={itemVariants}
            whileHover={{ scale: 1.02 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <Search className="search-icon" size={20} />
            <input 
              type="text" 
              placeholder="Search mechanics or spare parts..." 
            />
            <Button variant="primary" size="large">
              Search
              <ArrowRight size={18} />
            </Button>
          </motion.div>

          <motion.div 
            className="hero-app-download"
            variants={itemVariants}
          >
            <p>Or download our mobile app for a better experience</p>
            <div className="app-buttons">
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Link to="/download-app">
                  <Button variant="special" leftIcon={<Apple size={20}/>}>
                    App Store
                  </Button>
                </Link>
              </motion.div>
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Link to="/download-app">
                  <Button variant="special" leftIcon={<Smartphone size={20}/>}>
                    Play Store
                  </Button>
                </Link>
              </motion.div>
            </div>
          </motion.div>
        </motion.div>

        {/* Scroll Indicator */}
        <motion.div 
          className="scroll-indicator"
          animate={{ y: [0, 10, 0] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <div className="scroll-line"></div>
        </motion.div>
      </motion.section>

      {/* Stats Section */}
      <motion.section 
        className="stats-section"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <div className="stats-container">
          <motion.div 
            className="stat-item"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
          >
            <Users size={40} className="stat-icon" />
            <h3>10,000+</h3>
            <p>Happy Customers</p>
          </motion.div>
          <motion.div 
            className="stat-item"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
          >
            <Zap size={40} className="stat-icon" />
            <h3>15 Min</h3>
            <p>Average Response</p>
          </motion.div>
          <motion.div 
            className="stat-item"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
          >
            <Clock size={40} className="stat-icon" />
            <h3>24/7</h3>
            <p>Available Support</p>
          </motion.div>
        </div>
      </motion.section>

      {/* Features Section */}
      <section className="features-section">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <h2>Why Choose MechaSpare?</h2>
          <p className="section-subtitle">Everything you need for reliable roadside assistance</p>
        </motion.div>
        
        <motion.div 
          className="features-grid"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
        >
          {features.map((feature, index) => (
            <motion.div
              key={index}
              className={`feature-item feature-${feature.color}`}
              variants={itemVariants}
              whileHover={{ 
                scale: 1.05, 
                y: -10,
                transition: { duration: 0.3 }
              }}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: feature.delay }}
            >
              <div className="feature-icon-wrapper">
                <feature.icon className="feature-icon" size={32} />
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* How It Works Section */}
      <section className="how-it-works">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <h2>How It Works</h2>
          <p className="section-subtitle">Get help in three simple steps</p>
        </motion.div>
        
        <div className="steps">
          {steps.map((step, index) => (
            <motion.div
              key={index}
              className="step"
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: step.delay, duration: 0.6 }}
              whileHover={{ 
                scale: 1.05,
                transition: { duration: 0.3 }
              }}
            >
              <div className="step-number">{step.number}</div>
              <div className="step-icon-wrapper">
                <step.icon className="step-icon" size={40} />
              </div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
              {index < steps.length - 1 && (
                <motion.div 
                  className="step-connector"
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: step.delay + 0.3, duration: 0.5 }}
                />
              )}
            </motion.div>
          ))}
        </div>
      </section>

      {/* Testimonials Section */}
      <section className="testimonials">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <h2>What Our Customers Say</h2>
          <p className="section-subtitle">Real stories from real drivers</p>
        </motion.div>
        
        <div className="testimonial-cards">
          {testimonials.map((testimonial, index) => (
            <motion.div
              key={index}
              className="testimonial"
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.2, duration: 0.6 }}
              whileHover={{ 
                scale: 1.03,
                y: -5,
                transition: { duration: 0.3 }
              }}
            >
              <div className="testimonial-quote">"</div>
              <p>{testimonial.text}</p>
              <div className="testimonial-author">
                <span className="author-name">{testimonial.author}</span>
                <span className="author-role">{testimonial.role}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA Section */}
      <motion.section 
        className="cta"
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
      >
        <div className="cta-content">
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
          >
            Need Help Right Now?
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
          >
            Connect with the nearest mechanic instantly or order spare parts online.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.4 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <Link to="/request-service">
              <Button variant="primary" size="large">
                Get Help Now
                <ArrowRight size={20} />
              </Button>
            </Link>
          </motion.div>
        </div>
      </motion.section>
    </div>
  );
};

export default HomePage;
