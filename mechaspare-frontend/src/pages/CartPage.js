// src/pages/CartPage.js

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Trash2, ShoppingCart, Minus, Plus, Truck } from 'lucide-react';
import { useCartStore } from '../stores/cartStore';
import Button from '../components/UI/Button';
import { useToast } from '../contexts/ToastContext';
import './CartPage.scss';

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-PK')}`;
const SHIPPING = 500;

const CartPage = () => {
  const { items, removeFromCart, updateQuantity, clearCart } = useCartStore();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const safely = (fn) => (...args) => fn(...args).catch((e) => showToast(e.message, 'error'));
  const remove = safely(removeFromCart);
  const setQty = safely(updateQuantity);

  const count = items.reduce((n, i) => n + i.quantity, 0);
  const subtotal = items.reduce((t, i) => t + i.price * i.quantity, 0);
  const total = subtotal + (subtotal > 0 ? SHIPPING : 0);

  if (items.length === 0) {
    return (
      <div className="cart">
        <header className="page-head"><h1>Your cart</h1></header>
        <div className="empty-state">
          <ShoppingCart className="empty-icon" />
          <h3>Your cart is empty</h3>
          <p>Find the part you need and add it here. Delivery is cash on delivery.</p>
          <Link to="/spare-parts"><Button size="large">Browse spare parts</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="cart">
      <header className="page-head page-head__row">
        <div>
          <h1>Your cart</h1>
          <p>{count} {count === 1 ? 'item' : 'items'}</p>
        </div>
        <button
          type="button"
          className="cart__clear"
          onClick={() => { if (window.confirm('Remove everything from your cart?')) clearCart(); }}
        >
          Empty cart
        </button>
      </header>

      <div className="cart__layout">
        <ul className="cart__items">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.id}
                className="cart-line"
                layout
                exit={{ opacity: 0, x: -30, transition: { duration: 0.18 } }}
              >
                <Link to={`/spare-parts/${item.id}`} className="cart-line__img bay"><img src={item.image} alt="" /></Link>
                <div className="cart-line__info">
                  <Link to={`/spare-parts/${item.id}`} className="cart-line__name">{item.name}</Link>
                  <span>{pkr(item.price)} each</span>
                </div>
                <div className="cart-line__qty" role="group" aria-label={`Quantity of ${item.name}`}>
                  <button type="button" aria-label="One less" disabled={item.quantity <= 1} onClick={() => setQty(item.id, item.quantity - 1)}><Minus size={15} /></button>
                  <span>{item.quantity}</span>
                  <button type="button" aria-label="One more" disabled={item.stock != null && item.quantity >= item.stock} onClick={() => setQty(item.id, item.quantity + 1)}><Plus size={15} /></button>
                </div>
                <strong className="cart-line__total">{pkr(item.price * item.quantity)}</strong>
                <button type="button" className="cart-line__remove" onClick={() => remove(item.id)} aria-label={`Remove ${item.name}`}><Trash2 size={18} /></button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        <aside className="order-summary">
          <h2>Order summary</h2>
          <div className="summary-row"><span>Items</span><span>{pkr(subtotal)}</span></div>
          <div className="summary-row"><span>Delivery</span><span>{pkr(SHIPPING)}</span></div>
          <div className="summary-total"><span>Total</span><span>{pkr(total)}</span></div>
          <Button fullWidth size="large" onClick={() => navigate('/checkout')}>Go to checkout</Button>
          <p className="order-summary__note"><Truck size={16} /> Delivered in 1–3 days. Pay cash when it arrives.</p>
        </aside>
      </div>
    </div>
  );
};

export default CartPage;
