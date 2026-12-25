// src/components/SpareParts/ProductCard.js
//
// A part standing in its tinted bay with the price on a number plate. The
// name is the link (it covers the whole card); compare and add-to-cart are
// real buttons beside it, not inside it.

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, GitCompare, Check, ShoppingCart, Loader2 } from 'lucide-react';
import { useComparisonStore } from '../../stores/comparisonStore';
import { useCartStore } from '../../stores/cartStore';
import { useToast } from '../../contexts/ToastContext';
import { flyToCart } from '../../utils/flyToCart';
import PricePlate from '../Cards/PricePlate';
import './ProductCard.scss';
import { useT } from '../../i18n';

const ProductCard = ({ part }) => {
  const t = useT();
  const isOutOfStock = !(part.stock > 0);
  const lowStock = part.stock > 0 && part.stock <= 5;
  const saving = part.oldPrice > part.price ? Math.round((1 - part.price / part.oldPrice) * 100) : 0;
  const { addToCompare, compareItems } = useComparisonStore();
  const isInCompare = compareItems.some((item) => item.id === part.id);
  const addToCart = useCartStore((s) => s.addToCart);
  const { showToast } = useToast();
  const [cart, setCart] = useState('idle'); // idle | adding | added
  const img = useRef(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const add = async () => {
    if (cart !== 'idle') return;
    setCart('adding');
    try {
      await addToCart(part, 1);
      flyToCart(img.current);
      setCart('added');
      timer.current = setTimeout(() => setCart('idle'), 1800);
    } catch (e) {
      setCart('idle');
      showToast(e.message || 'Could not add to cart', 'error');
    }
  };

  return (
    <article className={`product-card ${isOutOfStock ? 'is-sold-out' : ''}`} data-cat={part.category}>
      <div className="product-card__media bay">
        <img ref={img} src={part.image} alt="" loading="lazy" decoding="async" />
        {isOutOfStock && <span className="product-card__flag">{t('Out of stock')}</span>}
        {lowStock && <span className="product-card__flag product-card__flag--low">{t('Only {stock} left', { stock: part.stock })}</span>}
        {!isOutOfStock && !lowStock && saving > 0 && <span className="product-card__flag product-card__flag--save">{t('{saving}% off', { saving })}</span>}
      </div>
      <PricePlate value={part.price} className="product-card__plate" />
      <div className="product-card__body">
        <h3 className="product-card__name">
          <Link to={`/spare-parts/${part.id}`} className="product-card__link">{part.name}</Link>
        </h3>
        <p className="product-card__meta">{t(part.category)}{part.company ? (' ' + t('for {company}', { company: part.company })) : ''}</p>
        <div className="product-card__foot">
          <span className="product-card__facts">
            {part.rating > 0 && (
              <span className="product-card__rating" role="img" aria-label={t('Rated {rating} out of 5 from {reviews} reviews', { rating: part.rating, reviews: part.reviews })}>
                <Star size={14} /> {part.rating.toFixed(1)} <small>({part.reviews})</small>
              </span>
            )}
            {saving > 0 && <s>{t('PKR {x}', { x: Number(part.oldPrice).toLocaleString('en-PK') })}</s>}
          </span>
          <button
            type="button"
            className={`product-card__btn ${isInCompare ? 'is-on' : ''}`}
            onClick={() => addToCompare(part)}
            disabled={isInCompare}
            aria-label={isInCompare ? t('{name} added to comparison', { name: part.name }) : t('Compare {name}', { name: part.name })}
            title={isInCompare ? t('Added to comparison') : t('Compare')}
          >
            {isInCompare ? <Check size={18} /> : <GitCompare size={18} />}
          </button>
          {!isOutOfStock && (
            <button
              type="button"
              className={`product-card__btn product-card__btn--cart is-${cart}`}
              onClick={add}
              aria-label={cart === 'added' ? t('{name} is in your cart', { name: part.name }) : t('Add {name} to cart', { name: part.name })}
              title={cart === 'added' ? t('In your cart') : t('Add to cart')}
            >
              {cart === 'adding' ? <Loader2 size={18} className="product-card__spin" /> : cart === 'added' ? <Check size={20} strokeWidth={3} /> : <ShoppingCart size={18} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default React.memo(ProductCard);
