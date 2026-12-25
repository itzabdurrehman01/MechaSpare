// src/pages/ProductDetailPage.js

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Star, Heart, Truck, Bell, BellRing, ShieldCheck, RotateCcw, Wrench, Minus, Plus, Share2, Check, X, ChevronRight, BadgeCheck, Loader2,
} from 'lucide-react';
import { sparePartsService } from '../services/sparePartsService';
import PricePlate from '../components/Cards/PricePlate';
import ProductCard from '../components/SpareParts/ProductCard';
import { useToast } from '../contexts/ToastContext';
import { useCartStore } from '../stores/cartStore';
import { useWishlistStore } from '../stores/wishlistStore';
import useAuth from '../hooks/useAuth';
import { usePrices } from '../stores/siteStore';
import { useT } from '../i18n';
import api from '../services/apiService';
import { usePageMeta } from '../hooks/usePageMeta';
import './ProductDetailPage.scss';

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-PK')}`;
const MAKES = ['Suzuki', 'Toyota', 'Honda', 'Kia', 'Hyundai', 'Daihatsu', 'Changan', 'MG', 'Nissan'];

// "2015-2022" or "2018" against a year.
const yearFits = (range, year) => {
  if (!range || !year) return true;
  const [a, b] = String(range).split('-').map((n) => Number(n.trim()));
  if (!b) return Number(year) === a;
  return Number(year) >= a && Number(year) <= b;
};

const Stars = ({ value, size = 16 }) => (
  <span className="pd-stars" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={i <= Math.round(value) ? 'is-on' : ''} />)}
  </span>
);

const ProductDetailPage = () => {
  const { partId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { isAuthenticated, user } = useAuth();
  const addToCart = useCartStore((s) => s.addToCart);
  const toggleCart = useCartStore((s) => s.toggleCart);
  const { addToWishlist, removeFromWishlist, items: wishlistItems } = useWishlistStore();

  const t = useT();
  const fittingPrice = usePrices()?.fittingPrice || 0;
  const [withFitting, setWithFitting] = useState(false);
  const [alertOn, setAlertOn] = useState(false);

  const [part, setPart] = useState(undefined);
  usePageMeta(part && {
    title: `${part.name} – PKR ${Number(part.price || 0).toLocaleString('en-US')} | MechaSpare`,
    desc: `${part.name}${part.brand ? ` by ${part.brand}` : ''}. ${part.stock > 0 ? 'In stock' : 'Out of stock'}, cash on delivery across Pakistan.`,
  });
  const [imageIdx, setImageIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [related, setRelated] = useState([]);
  const [fit, setFit] = useState(() => {
    try { return JSON.parse(localStorage.getItem('mechaspare-last-vehicle')) || { make: '', model: '', year: '' }; } catch { return { make: '', model: '', year: '' }; }
  });
  const [review, setReview] = useState({ rating: 0, comment: '' });
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    let alive = true;
    setPart(undefined);
    setQty(1);
    setImageIdx(0);
    sparePartsService.getSparePartById(partId)
      .then((p) => {
        if (!alive) return;
        setPart(p);
        sparePartsService.getSpareParts({ category: p.category, limit: 5 })
          .then((r) => alive && setRelated((r.spareParts || []).filter((x) => x.id !== p.id).slice(0, 4)))
          .catch(() => {});
      })
      .catch(() => alive && setPart(null));
    return () => { alive = false; };
  }, [partId]);

  // "Tell me when it's back": only asked about when it's sold out.
  const soldOut = !!part && !(part.stock > 0);
  useEffect(() => {
    setAlertOn(false);
    if (soldOut && isAuthenticated) api.get(`/spare-parts/${partId}/alert`).then((r) => setAlertOn(r.data.on)).catch(() => {});
  }, [soldOut, isAuthenticated, partId]);

  const compat = useMemo(() => (Array.isArray(part?.compatibility) ? part.compatibility : []), [part]);
  const fitResult = useMemo(() => {
    if (!fit.make || compat.length === 0) return null;
    const sameMake = compat.filter((c) => c.make.toLowerCase() === fit.make.toLowerCase());
    if (sameMake.length === 0) return { ok: false, text: `Not listed for ${fit.make} cars.` };
    const model = fit.model.trim().toLowerCase();
    const match = sameMake.find((c) => (!model || c.model.toLowerCase().includes(model) || model.includes(c.model.toLowerCase())) && yearFits(c.year, fit.year));
    if (match) return { ok: true, text: `Fits ${match.make} ${match.model} ${match.year || ''}`.trim() };
    return { ok: false, text: `Listed for ${sameMake.map((c) => `${c.model} ${c.year || ''}`.trim()).join(', ')}, not your ${fit.model || fit.make} ${fit.year}.`.replace(/\s+/g, ' ') };
  }, [fit, compat]);

  if (part === undefined) {
    return (
      <div className="pd pd--loading" aria-busy="true">
        <div className="pd-skel pd-skel--img" />
        <div className="pd-skel-col"><div className="pd-skel" /><div className="pd-skel pd-skel--short" /><div className="pd-skel pd-skel--tall" /></div>
      </div>
    );
  }
  if (part === null) {
    return (
      <div className="pd pd--missing">
        <h1>This part isn’t available</h1>
        <p>It may have been removed or sold out for good.</p>
        <Link to="/spare-parts" className="pd-btn pd-btn--primary">Browse spare parts</Link>
      </div>
    );
  }

  const id = part.id;
  const inStock = part.stock > 0;
  const lowStock = inStock && part.stock <= 5;
  const isWishlisted = wishlistItems.some((i) => (i.id || i._id) === id);
  const saving = part.oldPrice > part.price ? part.oldPrice - part.price : 0;
  const specs = Array.isArray(part.specifications) ? part.specifications.map((s) => [s.label, s.value]) : Object.entries(part.specifications || {});
  const reviews = [...(part.reviewList || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const myReview = reviews.find((r) => String(r.user?._id || r.user) === String(user?.id || user?._id));
  const warrantyMonths = part.warranty?.duration || 0;

  const add = async (thenCheckout = false) => {
    setAdding(true);
    try {
      await addToCart({ ...part, id }, qty);
      if (withFitting) sessionStorage.setItem('mechaspare-fitting', 'true'); // ticked for them at checkout
      if (thenCheckout) navigate('/checkout');
      else { showToast(`${qty} x ${part.name} added to your cart`, 'success'); toggleCart(); }
    } catch (e) {
      showToast(e.message || 'Could not add to cart', 'error');
    } finally {
      setAdding(false);
    }
  };

  const toggleAlert = async () => {
    if (!isAuthenticated) { navigate(`/auth?redirect=/spare-parts/${id}`); return; }
    try {
      const { data } = await api[alertOn ? 'delete' : 'post'](`/spare-parts/${id}/alert`);
      setAlertOn(data.on);
      showToast(data.on ? t('We’ll tell you as soon as it’s back.') : t('You won’t get a message about this part.'), 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const toggleWishlist = () => {
    if (isWishlisted) { removeFromWishlist(id); showToast('Removed from your wishlist', 'info'); }
    else { addToWishlist({ ...part, id }); showToast('Saved to your wishlist', 'success'); }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: part.name, url });
      else { await navigator.clipboard.writeText(url); showToast('Link copied', 'success'); }
    } catch { /* cancelled */ }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!review.rating) { showToast('Choose a star rating first.', 'error'); return; }
    setPosting(true);
    try {
      await sparePartsService.addReview(id, review.rating, review.comment.trim());
      showToast('Thanks for your review!', 'success');
      setReview({ rating: 0, comment: '' });
      setPart(await sparePartsService.getSparePartById(partId));
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="pd">
      <nav className="pd-crumbs" aria-label="Breadcrumb">
        <Link to="/spare-parts">Spare parts</Link>
        <ChevronRight size={14} />
        <span>{part.category}</span>
        <ChevronRight size={14} />
        <span aria-current="page">{part.name}</span>
      </nav>

      <div className="pd-main">
        {/* Gallery */}
        <div className="pd-gallery">
          <div className="pd-gallery__main bay" data-cat={part.category} key={imageIdx}>
            <img src={part.images[imageIdx]} alt={part.name} />
            {!inStock && <span className="pd-flag">Out of stock</span>}
            {saving > 0 && inStock && <span className="pd-flag pd-flag--save">Save {pkr(saving)}</span>}
          </div>
          {part.images.length > 1 && (
            <div className="pd-gallery__thumbs">
              {part.images.map((src, i) => (
                <button type="button" key={src} className={i === imageIdx ? 'is-on' : ''} onClick={() => setImageIdx(i)} aria-label={`Image ${i + 1}`}>
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Buy box */}
        <div className="pd-info">
          <p className="pd-brand">{part.brand} <span>Part no. {part.partNumber}</span></p>
          <h1>{part.name}</h1>
          <a href="#reviews" className="pd-rating">
            <Stars value={part.rating} /> <b>{part.rating ? part.rating.toFixed(1) : 'No ratings'}</b> <span>({part.reviews} reviews)</span>
          </a>

          <div className="pd-price">
            <PricePlate value={part.price} size="lg" />
            {saving > 0 && <s>{pkr(part.oldPrice)}</s>}
          </div>

          <p className={`pd-stock ${inStock ? (lowStock ? 'is-low' : 'is-in') : 'is-out'}`}>
            {inStock ? (lowStock ? `Only ${part.stock} left in stock` : 'In stock, ready to ship') : 'Out of stock'}
          </p>

          {/* Fit check */}
          {compat.length > 0 && (
            <div className="pd-fit">
              <p className="pd-fit__title">Does it fit your car?</p>
              <div className="pd-fit__row">
                <select aria-label="Make" value={fit.make} onChange={(e) => setFit({ ...fit, make: e.target.value })}>
                  <option value="">Make</option>
                  {MAKES.map((m) => <option key={m}>{m}</option>)}
                </select>
                <input aria-label="Model" placeholder="Model" value={fit.model} onChange={(e) => setFit({ ...fit, model: e.target.value })} />
                <input aria-label="Year" placeholder="Year" inputMode="numeric" maxLength={4} value={fit.year} onChange={(e) => setFit({ ...fit, year: e.target.value.replace(/\D/g, '') })} />
              </div>
              {fitResult && (
                <p className={`pd-fit__result ${fitResult.ok ? 'is-ok' : 'is-no'}`}>
                  {fitResult.ok ? <Check size={16} /> : <X size={16} />} {fitResult.text}
                </p>
              )}
            </div>
          )}

          {!inStock && (
            <button type="button" className={`pd-btn pd-btn--primary pd-alert ${alertOn ? 'is-on' : ''}`} aria-pressed={alertOn} onClick={toggleAlert}>
              {alertOn ? <BellRing size={18} /> : <Bell size={18} />} {alertOn ? t('We’ll tell you when it’s back') : t('Tell me when it’s back')}
            </button>
          )}
          {inStock && fittingPrice > 0 && (
            <label className="pd-withfit">
              <input type="checkbox" checked={withFitting} onChange={(e) => setWithFitting(e.target.checked)} />
              <Wrench size={20} aria-hidden="true" />
              <span><b>{t('Send a mechanic to fit it')}</b> {t('{price}, paid after the work is done.', { price: pkr(fittingPrice) })}</span>
            </label>
          )}
          {inStock && (
            <div className="pd-buy">
              <div className="pd-qty" role="group" aria-label="Quantity">
                <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="One less" disabled={qty <= 1}><Minus size={16} /></button>
                <span aria-live="polite">{qty}</span>
                <button type="button" onClick={() => setQty((q) => Math.min(part.stock, q + 1))} aria-label="One more" disabled={qty >= part.stock}><Plus size={16} /></button>
              </div>
              <button type="button" className="pd-btn pd-btn--primary" onClick={() => add(false)} disabled={adding}>
                {adding ? <Loader2 className="spin" size={18} /> : `Add to cart for ${pkr(part.price * qty)}`}
              </button>
            </div>
          )}
          <div className="pd-actions">
            {inStock && <button type="button" className="pd-btn pd-btn--dark" onClick={() => add(true)} disabled={adding}>Buy now</button>}
            <button type="button" className={`pd-btn pd-btn--ghost ${isWishlisted ? 'is-on' : ''}`} onClick={toggleWishlist} aria-pressed={isWishlisted}>
              <Heart size={18} /> {isWishlisted ? 'Saved' : 'Save'}
            </button>
            <button type="button" className="pd-btn pd-btn--ghost" onClick={share}><Share2 size={18} /> Share</button>
          </div>

          <ul className="pd-perks">
            <li><Truck size={18} /> <span><b>Delivery in 1–3 days</b> in major cities. PKR 500 delivery, cash on delivery.</span></li>
            <li><ShieldCheck size={18} /> <span><b>{warrantyMonths ? `${warrantyMonths}-month ${part.warranty?.type || 'manufacturer'} warranty` : 'Genuine part'}</b>{warrantyMonths ? ' against manufacturing faults.' : ', checked before dispatch.'}</span></li>
            <li><RotateCcw size={18} /> <span><b>7-day returns</b> if it doesn’t fit and hasn’t been installed.</span></li>
          </ul>

          {!fittingPrice && <Link to="/request-service" className="pd-fitting">
            <Wrench size={20} />
            <span><b>Need it fitted?</b> Book a nearby mechanic to install it at your place.</span>
            <ChevronRight size={18} />
          </Link>}
        </div>
      </div>

      {/* Details */}
      <div className="pd-details">
        <section>
          <h2>About this part</h2>
          <p className="pd-desc">{part.description}</p>
          {specs.length > 0 && (
            <table className="pd-specs">
              <tbody>
                {specs.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{String(v)}</td></tr>)}
              </tbody>
            </table>
          )}
        </section>
        <section>
          <h2>Fits these cars</h2>
          {compat.length === 0 ? <p className="pd-desc">Universal fit, or not specified by the seller.</p> : (
            <ul className="pd-compat">
              {compat.map((c, i) => <li key={c._id || i}><b>{c.make} {c.model}</b><span>{c.year}</span></li>)}
            </ul>
          )}
        </section>
      </div>

      {/* Reviews */}
      <section className="pd-reviews" id="reviews">
        <div className="pd-reviews__head">
          <h2>Reviews</h2>
          <div className="pd-reviews__score">
            <strong>{part.rating ? part.rating.toFixed(1) : '–'}</strong>
            <Stars value={part.rating} size={18} />
            <span>{part.reviews} ratings</span>
          </div>
        </div>

        {isAuthenticated && user?.role === 'customer' && !myReview && (
          <form className="pd-review-form" onSubmit={submitReview}>
            <p>Bought this part? Tell other drivers how it went.</p>
            <div className="pd-review-form__stars" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((i) => (
                <button type="button" key={i} role="radio" aria-checked={review.rating === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} onClick={() => setReview({ ...review, rating: i })}>
                  <Star size={26} className={i <= review.rating ? 'is-on' : ''} />
                </button>
              ))}
            </div>
            <textarea rows={3} maxLength={500} placeholder="How was the quality and fit? (optional)" value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} />
            <button type="submit" className="pd-btn pd-btn--primary" disabled={posting}>{posting ? 'Posting…' : 'Post review'}</button>
          </form>
        )}
        {!isAuthenticated && <p className="pd-desc"><Link to={`/auth?redirect=/spare-parts/${id}`}>Log in</Link> to write a review.</p>}

        {reviews.length === 0 ? (
          <p className="pd-desc">No written reviews yet.</p>
        ) : (
          <ul className="pd-review-list">
            {reviews.map((r) => (
              <li key={r._id}>
                <div className="pd-review-list__top">
                  <strong>{r.user?.name || 'Customer'}</strong>
                  {r.verifiedPurchase && <span className="pd-verified"><BadgeCheck size={14} /> Verified purchase</span>}
                  <time>{new Date(r.createdAt).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })}</time>
                </div>
                <Stars value={r.rating} size={14} />
                {r.comment && <p>{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {related.length > 0 && (
        <section className="pd-related">
          <h2>More {part.category.toLowerCase()} parts</h2>
          <div className="pd-related__grid">
            {related.map((p) => <ProductCard key={p.id} part={p} />)}
          </div>
        </section>
      )}
    </div>
  );
};

export default ProductDetailPage;
