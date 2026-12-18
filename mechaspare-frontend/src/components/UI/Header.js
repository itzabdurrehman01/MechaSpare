// src/components/UI/Header.js

import React, { useState, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Sun, Moon } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import { useThemeStore } from "../../stores/themeStore";
import Button from "./Button";
import ProfileDropdown from "./ProfileDropdown";
import logo from "../../assets/images/logo.PNG";
import MiniCart from '../Cart/MiniCart';
import "./Header.scss";

const Header = () => {
  const { isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useThemeStore();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  
  const navigate = useNavigate();

  useEffect(() => {
    if (!isHomePage) {
      setIsScrolled(true);
      return;
    }
    const handleScroll = () => { setIsScrolled(window.scrollY > 50) };
    handleScroll();
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isHomePage, location.pathname]);

  const headerClasses = `site-header ${isHomePage ? 'homepage-variant' : ''} ${isScrolled ? 'scrolled' : ''} ${isMobileMenuOpen ? 'mobile-menu-active' : ''}`;

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const navLinks = (
    <>
      <NavLink to="/" className="nav-link">Home</NavLink>
      {isAuthenticated ? (
        <>
          <NavLink to="/request-service" className="nav-link">Mechanic</NavLink>
          <NavLink to="/spare-parts" className="nav-link">Spare Parts</NavLink>
        </>
      ) : (
        <>
          <NavLink to="/about" className="nav-link">About Us</NavLink>
          <NavLink to="/contact" className="nav-link">Contact Us</NavLink>
        </>
      )}
    </>
  );

  return (
    <motion.header 
      className={headerClasses}
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      <div className="header-container">
        <Link to="/" className="header-brand" onClick={closeMobileMenu}>
          <img src={logo} alt="MechaSpare Logo" className="app-logo" loading="lazy" decoding="async" />
          <span className="brand-name">MechaSpare</span>
        </Link>
        <nav className="header-nav">
          <div className="desktop-nav">
            {navLinks}
            <button 
              onClick={toggleTheme} 
              className="theme-toggle-btn" 
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            </button>
            {isAuthenticated ? (
              <ProfileDropdown />
            ) : (
              <>
                <NavLink to="/auth" className="nav-link">Login / Sign Up</NavLink>
                <Link to="/download-app">
                  <Button variant="special">Download App</Button>
                </Link>
              </>
            )}
          </div>
        </nav>
        <button className="hamburger-menu" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
          <div className="bar"></div>
          <div className="bar"></div>
          <div className="bar"></div>
        </button>
      </div>
      
      <div className="mobile-nav-overlay" onClick={closeMobileMenu}>
        <nav className="mobile-nav" onClick={(e) => e.stopPropagation()}>
          {React.Children.map(navLinks.props.children, child => {
            if (React.isValidElement(child)) {
              return React.cloneElement(child, { onClick: closeMobileMenu });
            }
            return child;
          })}
          <div className="mobile-nav-actions">
             <button 
              onClick={toggleTheme} 
              className="theme-toggle-btn-mobile" 
              aria-label="Toggle theme"
              style={{ background: 'transparent', border: '1px solid currentColor', borderRadius: '4px', cursor: 'pointer', color: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.5rem', margin: '1rem 0', width: '100%' }}
            >
              <span style={{ marginRight: '8px' }}>Switch Theme</span>
              {theme === 'light' ? <Moon size={20} /> : <Sun size={20} />}
            </button>
          </div>
          
          {isAuthenticated ? (
             <div className="mobile-auth-links">
                <Link to="/profile" onClick={closeMobileMenu}>My Profile</Link>
                <Link to="/history" onClick={closeMobileMenu}>My Services</Link>
                <button onClick={() => { closeMobileMenu(); logout(); navigate('/'); }}>Logout</button>
             </div>
          ) : (
             <Link to="/auth" className="mobile-auth-btn-container" onClick={closeMobileMenu}>
              <Button variant="primary" fullWidth>Login / Sign Up</Button>
            </Link>
          )}

            <MiniCart />
          <Link to="/download-app" className="mobile-download-btn-container" onClick={closeMobileMenu}>
            <Button variant="special" fullWidth>Download App</Button>
          </Link>
        </nav>
      </div>
    </motion.header>
  );
};

export default Header;
