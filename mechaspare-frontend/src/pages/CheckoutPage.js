// src/pages/CheckoutPage.js

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCartStore } from '../stores/cartStore';
import { useToast } from '../contexts/ToastContext';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import api from '../services/apiService';
import useAuth from '../hooks/useAuth';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import FittingForm, { emptyFitting, fittingProblem } from '../components/Booking/FittingForm';
import { loadSite, usePrices } from '../stores/siteStore';
import { useT } from '../i18n';
import { Lock } from 'lucide-react';
import './CartPage.scss';
import './CheckoutPage.scss';

const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];

const CheckoutPage = () => {
    const { items, clearCart } = useCartStore();
    const navigate = useNavigate();
    const { showToast } = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [payMethod, setPayMethod] = useState('cod');
    const t = useT();
    const [fitting, setFitting] = useState(() => sessionStorage.getItem('mechaspare-fitting') === 'true');
    const [fit, setFit] = useState(emptyFitting);
    // One price per different part; 0 means the price is agreed with the mechanic later.
    const fittingPrice = (usePrices()?.fittingPrice || 0) * items.length;
    const chooseFitting = (on) => { setFitting(on); sessionStorage.setItem('mechaspare-fitting', String(on)); };
    const [onlineMethods, setOnlineMethods] = useState([]);
    useEffect(() => { paymentService.methods().then(setOnlineMethods); }, []);
    const [canTransfer, setCanTransfer] = useState(false);
    const payingOnline = payMethod !== 'cod' && payMethod !== 'transfer';
    const [formData, setFormData] = useState({
        province: '',
        fullName: '',
        address: '',
        city: '',
        phone: ''
    });

    const { user } = useAuth();
    useEffect(() => { if (user) orderService.transferAccounts().then((a) => setCanTransfer(a.length > 0)).catch(() => {}); }, [user]);
    const [pricing, setPricing] = useState({ shippingFee: 500, freeShippingOver: 0 });
    const [credit, setCredit] = useState(0);
    const [useCredit, setUseCredit] = useState(false);
    const [promoInput, setPromoInput] = useState('');
    const [promo, setPromo] = useState(null); // { code, discount }
    const [promoError, setPromoError] = useState('');
    useEffect(() => {
        api.get('/settings/public').then((r) => setPricing(r.data)).catch(() => {});
        if (user?.role === 'customer') api.get('/users/referral').then((r) => setCredit(r.data.credit || 0)).catch(() => {});
    }, [user]);

    const subtotal = items.reduce((total, item) => total + ((item.price || 0) * (item.quantity || 1)), 0);
    const shipping = subtotal > 0 && !(pricing.freeShippingOver > 0 && subtotal >= pricing.freeShippingOver) ? pricing.shippingFee : 0;
    const promoOff = promo ? Math.min(promo.discount, subtotal) : 0;
    const creditOff = useCredit ? Math.min(credit, subtotal + shipping - promoOff) : 0;
    const total = Math.max(0, subtotal + shipping - promoOff - creditOff);

    const applyPromo = async (e) => {
        e?.preventDefault?.();
        setPromoError('');
        if (!promoInput.trim()) return;
        try {
            const { data } = await api.post('/promos/check', { code: promoInput.trim(), subtotal });
            setPromo(data);
        } catch (err) {
            setPromo(null);
            setPromoError(err.response?.data?.message || 'That code isn’t valid');
        }
    };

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

        const missing = fitting && fittingPrice > 0 && fittingProblem(fit);
        if (missing) {
            showToast(missing, 'error');
            document.getElementById('fitting')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
                paymentMethod: total === 0 ? 'cod' : payMethod,
                fitting,
                fittingDetails: fitting && fittingPrice > 0
                    ? { vehicle: { ...fit.vehicle, model: fit.vehicle.model.trim(), year: Number(fit.vehicle.year) }, location: fit.location, price: fittingPrice }
                    : undefined,
                promoCode: promo?.code,
                useCredit: creditOff > 0
            };

            // Create order
            const order = await orderService.createOrder(orderData);
            await clearCart();
            sessionStorage.removeItem('mechaspare-fitting');

            if (payingOnline && order.total > 0) {
                // Stock is held for an hour while they pay.
                await paymentService.payOnline({ kind: 'order', ref: order._id, provider: payMethod });
                return;
            }
            showToast(payMethod === 'transfer' && order.total > 0 ? 'Order placed. Now send the transfer.' : 'Order placed successfully! Thank you for your purchase.', 'success');
            
            // Redirect to order confirmation or history
            setTimeout(() => {
                navigate('/history?tab=orders');
            }, 1500);
        } catch (error) {
            showToast(error.message || 'Failed to place order. Please try again.', 'error');
            if (fitting) loadSite(true); // the fitting price may have just changed
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="checkout-page">
            <header className="page-head">
                <h1>{t('Checkout')}</h1>
                <p>{t('Where should we deliver your parts?')}</p>
            </header>
            <div className="checkout-layout">
                <form className="checkout-form" onSubmit={handlePlaceOrder}>
                    <section>
                        <h2>{t('Delivery address')}</h2>
                        <InputField 
                            label={t('Full name')} 
                            name="fullName" 
                            value={formData.fullName}
                            onChange={handleInputChange}
                            required 
                        />
                        <InputField 
                            label={t('Address')} 
                            name="address" 
                            value={formData.address}
                            onChange={handleInputChange}
                            required 
                        />
                        <InputField 
                            label={t('City')} 
                            name="city" 
                            value={formData.city}
                            onChange={handleInputChange}
                            required 
                        />
                        <div className="form-group">
                            <label htmlFor="province">{t('Province')}{' '}<span className="input-field__required">*</span></label>
                            <select
                                id="province"
                                name="province"
                                                                value={formData.province}
                                onChange={handleInputChange}
                                required
                            >
                                <option value="">{t('Select province')}</option>
                                {PROVINCES.map((p) => <option key={p} value={p}>{t(p)}</option>)}
                            </select>
                        </div>
                        <InputField 
                            label={t('Mobile number')} 
                            name="phone" 
                            type="tel" 
                            value={formData.phone}
                            onChange={handleInputChange}
                            required 
                        />
                    </section>
                     <section id="fitting">
                        <h2>{t('Fitting')}</h2>
                        <label className="fitting-option">
                            <input type="checkbox" checked={fitting} onChange={(e) => chooseFitting(e.target.checked)} />
                            <span>
                                <strong>{fittingPrice > 0 ? t('Send a mechanic to fit it, {price}', { price: `PKR ${fittingPrice.toLocaleString()}` }) : t('Get it fitted by a mechanic')}</strong>
                                <small>{fittingPrice > 0 ? t('When your parts arrive, tap “Send my mechanic” in your orders. You pay the mechanic after the work is done.') : t('Once your parts arrive, book a mechanic in one tap from your orders. You agree the fitting price with them, like any job.')}</small>
                            </span>
                        </label>
                        {fitting && fittingPrice > 0 && <FittingForm value={fit} onChange={setFit} />}
                    </section>
                     <section>
                        <h2>{t('Payment')}</h2>
                        <div className="payment-options" role="radiogroup" aria-label={t('Payment method')}>
                            {[{ id: 'cod', label: 'Cash on delivery', note: t('Pay {price} in cash when your parts arrive.', { price: `PKR ${total.toLocaleString()}` }) },
                              ...(canTransfer ? [{ id: 'transfer', label: 'Bank or wallet transfer', note: 'Send the money to our account within 24 hours. We ship once it arrives.' }] : []),
                              ...onlineMethods.map((m) => ({ id: m.id, label: m.label, note: m.id === 'sandbox' ? 'Development only: no real money moves.' : 'Pay now on a secure page. We ship as soon as it’s paid.' }))
                            ].map((m) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    role="radio"
                                    aria-checked={payMethod === m.id}
                                    className={`payment-option ${payMethod === m.id ? 'payment-option--selected' : ''}`}
                                    onClick={() => setPayMethod(m.id)}
                                >
                                    <strong>{t(m.label)}</strong>
                                    <span>{t(m.note)}</span>
                                </button>
                            ))}
                        </div>
                        <p className="secure-checkout-info"><Lock size={14}/> {payingOnline ? t('You’ll pay on the provider’s secure page and come straight back.') : payMethod === 'transfer' ? t('You’ll see our account details as soon as you place the order.') : t('Your order is confirmed now; you only pay on delivery.')}</p>
                    </section>
                </form>
                <div className="order-summary">
                    <h2>{t('Your order')}</h2>
                    <div className="summary-items">
                        {items.map((item, index) => (
                            <div key={item.id || item._id || index} className="summary-item">
                                <img src={item.image || item.images?.[0]} alt={item.name} />
                                <div className="summary-item-details">
                                  <span className="item-name">{item.name} (x{item.quantity || 1})</span>
                                  <span className="item-price">{t('PKR {x}', { x: ((item.price || 0) * (item.quantity || 1)).toLocaleString() })}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="summary-row"><span>{t('Subtotal')}</span><span>{t('PKR {x}', { x: subtotal.toLocaleString() })}</span></div>
                    <form className="promo-box" onSubmit={applyPromo}>
                        <input aria-label={t('Promo code')} placeholder={t('Promo code')} value={promoInput} maxLength={20} onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoError(''); }} />
                        <button type="submit">{promo ? t('Applied') : t('Apply')}</button>
                    </form>
                    {promoError && <p className="promo-box__error" role="alert">{promoError}</p>}
                    {promo && <div className="summary-row summary-row--saving"><span>{t('Code {code}', { code: promo.code })}</span><span>{t('− PKR {x}', { x: promoOff.toLocaleString() })}</span></div>}
                    {credit > 0 && (
                        <label className="credit-toggle">
                            <input type="checkbox" checked={useCredit} onChange={(e) => setUseCredit(e.target.checked)} />
                            <span>{t('Use my credit (PKR {x})', { x: credit.toLocaleString() })}</span>
                        </label>
                    )}
                    {creditOff > 0 && <div className="summary-row summary-row--saving"><span>{t('Credit')}</span><span>{t('− PKR {x}', { x: creditOff.toLocaleString() })}</span></div>}
                    <div className="summary-row"><span>{t('Shipping')}</span><span>{shipping ? `PKR ${shipping.toLocaleString()}` : t('Free')}</span></div>
                    <div className="summary-total"><span>{t('Total')}</span><strong>{t('PKR {x}', { x: total.toLocaleString() })}</strong></div>
                    {fitting && fittingPrice > 0 && <div className="summary-row"><span>{t('Fitting, paid to the mechanic later')}</span><span>{t('PKR {x}', { x: fittingPrice.toLocaleString() })}</span></div>}
                    <Button 
                        fullWidth 
                        size="large" 
                        onClick={handlePlaceOrder}
                        disabled={isLoading || items.length === 0}
                        loading={isLoading}
                    >
                        {isLoading ? (payingOnline ? t('Opening payment…') : t('Placing order…')) : payingOnline ? t('Pay PKR {x}', { x: total.toLocaleString() }) : t('Place order')}
                    </Button>
                </div>
            </div>
        </div>
    );
};

export default CheckoutPage;