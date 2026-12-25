// src/components/UI/Header.js

import React, { useState, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sun, Moon, ShoppingCart, Menu, X, ShieldCheck } from "lucide-react";
import useAuth from "../../hooks/useAuth";
import { useThemeStore } from "../../stores/themeStore";
import { useCartStore } from "../../stores/cartStore";
import ProfileDropdown from "./ProfileDropdown";
import logo from "../../assets/images/logo.PNG";
import MiniCart from '../Cart/MiniCart';
import ScrollProgress from '../Motion/ScrollProgress';
import "./Header.scss";
import { useT, useLanguageStore } from "../../i18n";

// The two things people come for are always visible, signed in or not.
const NAV = [
  { to: "/request-service", label: "Mechanics" },
  { to: "/spare-parts", label: "Spare parts" },
  { to: "/smart-diagnostics", label: "Diagnostics" },
  { to: "/support", label: "Help" },
];

const Header = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const t = useT();
  const { lang, setLang } = useLanguageStore();
  const otherLang = lang === 'ur' ? 'en' : 'ur';
  const { theme, toggleTheme } = useThemeStore();
  const cartCount = useCartStore((s) => s.items.reduce((n, i) => n + (i.quantity || 1), 0));
  const toggleCart = useCartStore((s) => s.toggleCart);
  const [isScrolled, setIsScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isHomePage = location.pathname === '/';

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu whenever the route changes.
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

  // Lock page scroll behind the open mobile menu.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  const isAdmin = user?.role === 'admin';

  return (
    <header className={`site-header ${isHomePage && !isScrolled ? 'is-over-hero' : ''} ${isScrolled ? 'is-scrolled' : ''}`}>
      <div className="site-header__bar">
        <Link to="/" className="site-header__brand" aria-label={t('MechaSpare home')}>
          <img src={logo} alt="" width="36" height="36" decoding="async" />
          <span>{t('MechaSpare')}</span>
        </Link>

        <nav className="site-header__nav" aria-label={t('Main')}>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className="site-header__link">
              {t(item.label)}
            </NavLink>
          ))}
          {isAdmin && <NavLink to="/admin" className="site-header__link">{t('Admin')}</NavLink>}
        </nav>

        <div className="site-header__actions">
          <button
            type="button"
            onClick={toggleTheme}
            className="icon-btn site-header__theme"
            aria-label={theme === 'light' ? t('Switch to dark theme') : t('Switch to light theme')}
          >
            {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
          </button>

          <button
            type="button"
            onClick={() => setLang(otherLang)}
            className="icon-btn site-header__lang"
            aria-label={otherLang === 'ur' ? t('اردو میں دیکھیں (Urdu)') : t('View in English')}
            lang={otherLang}
          >
            {otherLang === 'ur' ? 'اردو' : t('EN')}
          </button>

          <button type="button" className="icon-btn icon-btn--cart" onClick={toggleCart} aria-label={t('Open cart')}>
            <ShoppingCart size={19} />
            {cartCount > 0 && <span key={cartCount} className="icon-btn__badge" aria-label={t('{cartCount} items in cart', { cartCount })}>{cartCount}</span>}
          </button>

          {isAuthenticated ? (
            <ProfileDropdown />
          ) : (
            <>
              <NavLink to="/admin/login" className="site-header__login site-header__admin">
                <ShieldCheck size={16} aria-hidden="true" />
                {t('Admin')}
              </NavLink>
              <NavLink to="/auth" className="site-header__login">{t('Log in')}</NavLink>
            </>
          )}

          <Link to="/request-service" className="site-header__cta">{t('Request a mechanic')}</Link>

          <button
            type="button"
            className="icon-btn site-header__menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? t('Close menu') : t('Open menu')}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-menu"
            className="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <nav aria-label={t('Mobile')}>
              {NAV.map((item) => (
                <NavLink key={item.to} to={item.to} className="mobile-menu__link">{t(item.label)}</NavLink>
              ))}
              {isAdmin && <NavLink to="/admin" className="mobile-menu__link">{t('Admin')}</NavLink>}
              <button type="button" className="mobile-menu__link" onClick={toggleTheme}>
                {theme === 'light' ? t('Switch to dark theme') : t('Switch to light theme')}
              </button>
              <button type="button" className="mobile-menu__link" onClick={() => setLang(otherLang)} lang={otherLang}>
                {otherLang === 'ur' ? 'اردو میں دیکھیں' : t('View in English')}
              </button>
              {isAuthenticated ? (
                <>
                  <NavLink to="/history" className="mobile-menu__link">{t('My services & orders')}</NavLink>
                  {user?.role === 'customer' && <NavLink to="/garage" className="mobile-menu__link">{t('My cars')}</NavLink>}
                  {user?.role === 'customer' && <NavLink to="/become-a-mechanic" className="mobile-menu__link">{t('Become a mechanic')}</NavLink>}
                  <NavLink to="/settings" className="mobile-menu__link">{t('Account settings')}</NavLink>
                  <button
                    type="button"
                    className="mobile-menu__link mobile-menu__logout"
                    onClick={() => { logout(); navigate('/'); }}
                  >
                    {t('Log out')}
                  </button>
                </>
              ) : (
                <>
                  <NavLink to="/auth" className="mobile-menu__link">{t('Log in or sign up')}</NavLink>
                  <NavLink to="/admin/login" className="mobile-menu__link">{t('Admin portal')}</NavLink>
                </>
              )}
            </nav>
            <Link to="/request-service" className="site-header__cta site-header__cta--block">{t('Request a mechanic')}</Link>
          </motion.div>
        )}
      </AnimatePresence>

      <ScrollProgress />
      <MiniCart />
    </header>
  );
};

export default Header;
