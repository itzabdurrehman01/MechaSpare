// src/components/UI/Header.js

import React, { useState, useEffect } from "react";
// --- ADD useNavigate to the import line ---
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import useAuth from "../../hooks/useAuth";
import Button from "./Button";
import ProfileDropdown from "./ProfileDropdown";
import logo from "../../assets/images/logo.PNG";
import MiniCart from '../Cart/MiniCart';
import "./Header.scss";

const Header = () => {
  // --- ADD the logout function here ---
  const { isAuthenticated, user, logout } = useAuth();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  const location = useLocation();
  const isHomePage = location.pathname === '/';
  
  // --- ADD the navigate function here ---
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
          <img src={logo} alt="MechaLink Logo" className="app-logo" />
          <span className="brand-name">MechaLink</span>
        </Link>
        <nav className="header-nav">
          <div className="desktop-nav">
            {navLinks}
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
          
          {isAuthenticated ? (
             <div className="mobile-auth-links">
                <Link to="/profile" onClick={closeMobileMenu}>My Profile</Link>
                <Link to="/history" onClick={closeMobileMenu}>My Services</Link>
                {/* This line will now work correctly */}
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