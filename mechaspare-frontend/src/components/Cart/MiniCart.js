// src/components/Cart/MiniCart.js
import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useCartStore } from '../../stores/cartStore';
import { X } from 'lucide-react';
import Button from '../UI/Button';
import { useToast } from '../../contexts/ToastContext';
import './MiniCart.scss';
import { useT } from '../../i18n';

const MiniCart = () => {
  const t = useT();
  const { items, isOpen, toggleCart, removeFromCart: removeItem } = useCartStore();
  const { showToast } = useToast();
  const removeFromCart = (id) => removeItem(id).catch((e) => showToast(e.message, 'error'));
  const subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);

  return (
    <div className="mini-cart">
      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div 
              className="cart-overlay" 
              onClick={toggleCart}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.div 
              className="cart-sidebar"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'tween', ease: 'easeOut', duration: 0.3 }}
            >
              <div className="sidebar-header">
                <h3>{t('Shopping Cart')}</h3>
                <button onClick={toggleCart}><X /></button>
              </div>
              <div className="sidebar-body">
                {items.length > 0 ? (
                  items.map(item => (
                    <div key={item.id} className="cart-item">
                      <img src={item.image} alt={item.name} />
                      <div className="item-details">
                        <span className="name">{item.name}</span>
                        <span className="price">{t('{quantity} x PKR {x}', { quantity: item.quantity, x: item.price.toLocaleString() })}</span>
                      </div>
                      <button className="remove-btn" onClick={() => removeFromCart(item.id)}><X size={18}/></button>
                    </div>
                  ))
                ) : (
                  <p className="empty-message">{t('Your cart is empty.')}</p>
                )}
              </div>
              <div className="sidebar-footer">
                <div className="subtotal">
                  <span>{t('Subtotal')}</span>
                  <strong>{t('PKR {x}', { x: subtotal.toLocaleString() })}</strong>
                </div>
                <Link to="/cart" onClick={toggleCart}>
                  <Button fullWidth variant="primary">{t('View Cart & Checkout')}</Button>
                </Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MiniCart;