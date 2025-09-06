// src/pages/CheckoutPage.js

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useCartStore } from '../stores/cartStore';
import { useToast } from '../contexts/ToastContext';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import { Lock } from 'lucide-react';
import './CheckoutPage.scss';

const CheckoutPage = () => {
    const { items, clearCart } = useCartStore();
    const navigate = useNavigate();
    const { showToast } = useToast();

    const subtotal = items.reduce((total, item) => total + (item.price * item.quantity), 0);
    const shipping = subtotal > 0 ? 500 : 0;
    const total = subtotal + shipping;

    const handlePlaceOrder = (e) => {
        e.preventDefault();
        showToast("Order placed successfully! Thank you for your purchase.", 'success');
        clearCart();
        navigate('/history'); // Redirect to a "My Orders" page in the future
    };

    return (
        <div className="checkout-page">
            <div className="page-header">
                <h2>Checkout</h2>
            </div>
            <div className="checkout-layout">
                <form className="checkout-form" onSubmit={handlePlaceOrder}>
                    <section>
                        <h3>Shipping Information</h3>
                        <InputField label="Full Name" name="fullName" required />
                        <InputField label="Address" name="address" required />
                        <InputField label="City" name="city" required />
                        <InputField label="Phone Number" name="phone" type="tel" required />
                    </section>
                     <section>
                        <h3>Payment Details</h3>
                        <p className="secure-checkout-info"><Lock size={14}/> This is a secure 256-bit SSL encrypted payment.</p>
                        <InputField label="Card Number" name="cardNumber" placeholder="0000 0000 0000 0000" required />
                        <div className="form-row">
                            <InputField label="Expiry Date" name="expiry" placeholder="MM / YY" required />
                            <InputField label="CVC" name="cvc" placeholder="123" required />
                        </div>
                    </section>
                </form>
                <div className="order-summary">
                    <h3>Your Order</h3>
                    <div className="summary-items">
                        {items.map(item => (
                            <div key={item.id} className="summary-item">
                                <img src={item.image} alt={item.name} />
                                <div className="summary-item-details">
                                  <span className="item-name">{item.name} (x{item.quantity})</span>
                                  <span className="item-price">PKR {(item.price * item.quantity).toLocaleString()}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="summary-row"><span>Subtotal</span><span>PKR {subtotal.toLocaleString()}</span></div>
                    <div className="summary-row"><span>Shipping</span><span>PKR {shipping.toLocaleString()}</span></div>
                    <div className="summary-total"><span>Total</span><strong>PKR {total.toLocaleString()}</strong></div>
                    <Button fullWidth size="large" onClick={handlePlaceOrder}>Place Order</Button>
                </div>
            </div>
        </div>
    );
};

export default CheckoutPage;