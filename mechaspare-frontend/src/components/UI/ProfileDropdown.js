// src/components/UI/ProfileDropdown.js

import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Settings, LifeBuoy, LogOut, ChevronDown, Heart, Car, Wrench } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import GarageModal from '../Garage/GarageModal';
import './ProfileDropdown.scss';
import { useT } from '../../i18n';

const ProfileDropdown = () => {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const [isGarageOpen, setIsGarageOpen] = useState(false);
  const { user, logout } = useAuth();
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  // Close the dropdown if the user clicks outside of it
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    setIsOpen(false);
    navigate('/'); // Redirect to homepage after logout
  };
  
  const handleLinkClick = () => {
    setIsOpen(false);
  };

  return (
    <div className="profile-dropdown" ref={dropdownRef}>
      <button className="dropdown-toggle" onClick={() => setIsOpen(!isOpen)}>
        <span className="user-avatar">{user.name.charAt(0)}</span>
        <span className="user-name">{t('Hi, {x}', { x: user.name.split(' ')[0] })}</span>
        <ChevronDown 
          size={20} 
          className={`chevron-icon ${isOpen ? 'open' : ''}`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="dropdown-menu"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <ul>
              <li>
                <Link to="/settings" onClick={handleLinkClick}>
                  <User size={16} />{' '}{t('My Profile')}
                </Link>
              </li>
              <li>
                <Link to="/history" onClick={handleLinkClick}>
                  <Settings size={16} />{' '}{t('My Services')}
                </Link>
              </li>
              <li>
                <Link to="/garage" onClick={handleLinkClick}>
                  <Car size={16} />{' '}{t('My Cars')}
                </Link>
              </li>
              <li>
                <Link to="/become-a-mechanic" onClick={handleLinkClick}>
                  <Wrench size={16} />{' '}{t('Become a mechanic')}
                </Link>
              </li>
              <li>
                <Link to="/support" onClick={handleLinkClick}>
                  <LifeBuoy size={16} />{' '}{t('Support')}
                </Link>
              </li>
              <li>
                <button onClick={() => { setIsGarageOpen(true); setIsOpen(false); }} className="dropdown-item-btn">
                  <Car size={16} />{' '}{t('My Garage')}
                </button>
              </li>
              <li><Link to="/profile/wishlist" onClick={handleLinkClick}><Heart size={16} />{' '}{t('My Wishlist')}</Link></li>
              <li className="logout-item">
                <button onClick={handleLogout}>
                  <LogOut size={16} />{' '}{t('Logout')}
                </button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
      
      <GarageModal isOpen={isGarageOpen} onClose={() => setIsGarageOpen(false)} />
    </div>
  );
};

export default ProfileDropdown;