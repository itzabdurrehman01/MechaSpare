// src/components/Cart/FloatingCartButton.js

import React from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useCartStore } from '../../stores/cartStore';
import { ShoppingCart, ArrowRight } from 'lucide-react';
import './FloatingCartButton.scss';
import { useT } from '../../i18n';

const FloatingCartButton = () => {
  const t = useT();
  const { items } = useCartStore();
  
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);

  // The button will only be visible if there are items in the cart
  const isVisible = itemCount > 0;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          className="floating-cart-button-wrapper"
          initial={{ opacity: 0, y: 100 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 100 }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        >
          <Link to="/cart" className="floating-cart-link">
            <div className="cart-info">
              <ShoppingCart size={24} />
              <span className="item-count">{itemCount} {itemCount === 1 ? t('Item') : t('Items')}</span>
              <span className="separator">|</span>
              <span className="subtotal">{t('PKR {x}', { x: subtotal.toLocaleString() })}</span>
            </div>
            <div className="view-cart-action">
              <span>{t('View Cart')}</span>
              <ArrowRight size={20} />
            </div>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default FloatingCartButton;