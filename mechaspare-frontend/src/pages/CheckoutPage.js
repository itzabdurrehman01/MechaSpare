// src/pages/CheckoutPage.js

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCartStore } from '../stores/cartStore';
import { useToast } from '../contexts/ToastContext';
import { orderService } from '../services/orderService';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import { Lock } from 'lucide-react';
import './CartPage.scss';
import './CheckoutPage.scss';

const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];

const CheckoutPage = () => {
    const { items, clearCart } = useCartStore();
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [formData, setFormData] = useState({
        province: '',
        fullName: '',
        address: '',
        city: '',
        phone: ''
    });

    const subtotal = items.reduce((total, item) => total + ((item.price || 0) * (item.quantity || 1)), 0);
    const shipping = subtotal > 0 ? 500 : 0;
    const total = subtotal + shipping;

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handlePlaceOrder = async (e) => {
        e.preventDefault();
        
        // Validation
        if (!formData.fullName || !formData.address || !formData.city || !formData.province || !formData.phone) {
            showToast('Please fill in all shipping information', 'error');
            return;
        }

        if (items.length === 0) {
            showToast('Your cart is empty', 'error');
            return;
        }

        setIsLoading(true);

        try {
            // Prepare order data
            const orderItems = items.map(item => ({
                part: item.part || item._id || item.id,
                quantity: item.quantity || 1
            }));

            const shippingAddress = {
                fullName: formData.fullName,
                addressLine1: formData.address,
                city: formData.city,
                province: formData.province,
                phone: formData.phone
            };

            const orderData = {
                items: orderItems,
                shippingAddress,
                notes: 'Payment method: Cash on delivery'
            };

            // Create order
            await orderService.createOrder(orderData);
            
            showToast("Order placed successfully! Thank you for your purchase.", 'success');
            await clearCart();
            
            // Redirect to order confirmation or history
            setTimeout(() => {
                navigate('/history?tab=orders');
            }, 1500);
        } catch (error) {
            showToast(error.message || 'Failed to place order. Please try again.', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="checkout-page">
            <header className="page-head">
                <h1>Checkout</h1>
                <p>Where should we deliver your parts?</p>
            </header>
            <div className="checkout-layout">
                <form className="checkout-form" onSubmit={handlePlaceOrder}>
                    <section>
                        <h2>Delivery address</h2>
                        <InputField 
                            label="Full name" 
                            name="fullName" 
                            value={formData.fullName}
                            onChange={handleInputChange}
                            required 
                        />
                        <InputField 
                            label="Address" 
                            name="address" 
                            value={formData.address}
                            onChange={handleInputChange}
                            required 
                        />
                        <InputField 
                            label="City" 
                            name="city" 
                            value={formData.city}
                            onChange={handleInputChange}
                            required 
                        />
                        <div className="form-group">
                            <label htmlFor="province">Province <span className="input-field__required">*</span></label>
                            <select
                                id="province"
                                name="province"
                                                                value={formData.province}
                                onChange={handleInputChange}
                                required
                            >
                                <option value="">Select province</option>
                                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                            </select>
                        </div>
                        <InputField 
                            label="Mobile number" 
                            name="phone" 
                            type="tel" 
                            value={formData.phone}
                            onChange={handleInputChange}
                            required 
                        />
                    </section>
                     <section>
                        <h2>Payment</h2>
                        <div className="payment-option payment-option--selected">
                            <strong>Cash on delivery</strong>
                            <span>Pay PKR {total.toLocaleString()} in cash when your parts arrive. No card details needed.</span>
                        </div>
                        <p className="secure-checkout-info"><Lock size={14}/> Your order is confirmed now; you only pay on delivery.</p>
                    </section>
                </form>
                <div className="order-summary">
                    <h2>Your order</h2>
                    <div className="summary-items">
                        {items.map((item, index) => (
                            <div key={item.id || item._id || index} className="summary-item">
                                <img src={item.image || item.images?.[0]} alt={item.name} />
                                <div className="summary-item-details">
                                  <span className="item-name">{item.name} (x{item.quantity || 1})</span>
                                  <span className="item-price">PKR {((item.price || 0) * (item.quantity || 1)).toLocaleString()}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="summary-row"><span>Subtotal</span><span>PKR {subtotal.toLocaleString()}</span></div>
                    <div className="summary-row"><span>Shipping</span><span>PKR {shipping.toLocaleString()}</span></div>
                    <div className="summary-total"><span>Total</span><strong>PKR {total.toLocaleString()}</strong></div>
                    <Button 
                        fullWidth 
                        size="large" 
                        onClick={handlePlaceOrder}
                        disabled={isLoading || items.length === 0}
                        loading={isLoading}
                    >
                        {isLoading ? 'Placing Order...' : 'Place Order'}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default CheckoutPage;