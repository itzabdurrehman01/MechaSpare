// src/pages/CartPage.js

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCartStore } from '../stores/cartStore';
import Button from '../components/UI/Button';
import { Trash2, ShoppingCart } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useToast } from '../contexts/ToastContext';
import './CartPage.scss';

const CartPage = () => {
    const { items, removeFromCart: removeItem, updateQuantity: setQuantity, clearCart } = useCartStore();
    const navigate = useNavigate();
    const { showToast } = useToast();

    // Store actions throw with the server's message (e.g. not enough stock).
    const removeFromCart = (id) => removeItem(id).catch((e) => showToast(e.message, 'error'));
    const updateQuantity = (id, qty) => setQuantity(id, qty).catch((e) => showToast(e.message, 'error'));
    
    const subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);
    const shipping = subtotal > 0 ? 500 : 0;
    const total = subtotal + shipping;

    if (items.length === 0) {
        return (
            <div className="cart-page empty">
                <ShoppingCart size={80} className="empty-icon" />
                <h2>Your Cart is Empty</h2>
                <p>Looks like you haven't added any parts yet. Explore our marketplace to find what you need.</p>
                <Link to="/spare-parts"><Button size="large">Start Shopping</Button></Link>
            </div>
        )
    }

    return (
        <div className="cart-page">
            <div className="page-header">
                <h2>Shopping Cart ({items.length} {items.length === 1 ? 'item' : 'items'})</h2>
                <Button variant="outline" onClick={clearCart}>Clear Cart</Button>
            </div>
            <div className="cart-layout">
                <div className="cart-items-list">
                    <div className="cart-items-header">
                        <span>Product</span>
                        <span className="text-center">Quantity</span>
                        <span className="text-right">Total Price</span>
                        <span></span>
                    </div>
                    <AnimatePresence>
                        {items.map(item => (
                            <motion.div 
                                key={item.id} 
                                className="cart-item-row"
                                layout
                                initial={{ opacity: 0, y: -20 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: -50, transition: { duration: 0.2 } }}
                            >
                                <img src={item.image} alt={item.name} />
                                <div className="item-info">
                                    <h3>{item.name}</h3>
                                    <span>Unit Price: PKR {item.price.toLocaleString()}</span>
                                </div>
                                <div className="item-quantity">
                                    <input 
                                        type="number" 
                                        value={item.quantity} 
                                        onChange={(e) => updateQuantity(item.id, parseInt(e.target.value))}
                                        min="1"
                                    />
                                </div>
                                <div className="item-price">PKR {(item.price * item.quantity).toLocaleString()}</div>
                                <button className="remove-btn" onClick={() => removeFromCart(item.id)}><Trash2 /></button>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>

                <div className="order-summary">
                    <h3>Order Summary</h3>
                    <div className="summary-row"><span>Subtotal</span><span>PKR {subtotal.toLocaleString()}</span></div>
                    <div className="summary-row"><span>Shipping (Standard)</span><span>PKR {shipping.toLocaleString()}</span></div>
                    <div className="summary-total"><span>Total</span><strong>PKR {total.toLocaleString()}</strong></div>
                    <Button fullWidth size="large" onClick={() => navigate('/checkout')}>Proceed to Checkout</Button>
                </div>
            </div>
        </div>
    );
};

export default CartPage;