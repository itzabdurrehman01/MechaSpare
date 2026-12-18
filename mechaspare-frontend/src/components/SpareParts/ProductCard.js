// src/components/SpareParts/ProductCard.js

import React from 'react';
import { Link } from 'react-router-dom';
import { Star, GitCompare, Check } from 'lucide-react';
import { useComparisonStore } from '../../stores/comparisonStore';
import Tilt from '../Motion/Tilt';
import './ProductCard.scss';

const ProductCard = ({ part }) => {
  const isOutOfStock = !(part.stock > 0);
  const lowStock = part.stock > 0 && part.stock <= 5;
  const { addToCompare, compareItems } = useComparisonStore();
  const isInCompare = compareItems.some((item) => item.id === part.id);

  const handleCompare = (e) => {
    e.preventDefault();
    e.stopPropagation();
    addToCompare(part);
  };

  return (
    <Tilt className="product-card__tilt" max={7}>
    <Link to={`/spare-parts/${part.id}`} className={`product-card ${isOutOfStock ? 'is-sold-out' : ''}`}>
      <div className="product-card__media">
        <img src={part.image} alt="" loading="lazy" decoding="async" />
        {isOutOfStock && <span className="product-card__flag">Out of stock</span>}
        {lowStock && <span className="product-card__flag product-card__flag--low">Only {part.stock} left</span>}
        <button
          type="button"
          className={`product-card__compare ${isInCompare ? 'is-on' : ''}`}
          onClick={handleCompare}
          disabled={isInCompare}
          aria-label={isInCompare ? `${part.name} added to comparison` : `Compare ${part.name}`}
          title={isInCompare ? 'Added to comparison' : 'Compare'}
        >
          {isInCompare ? <Check size={16} /> : <GitCompare size={16} />}
        </button>
      </div>
      <div className="product-card__body">
        <span className="product-card__meta">{part.category}{part.company ? ` for ${part.company}` : ''}</span>
        <h3 className="product-card__name">{part.name}</h3>
        <div className="product-card__foot">
          <span className="product-card__price">
            PKR {Number(part.price).toLocaleString('en-PK')}
            {part.oldPrice > part.price && <s>PKR {Number(part.oldPrice).toLocaleString('en-PK')}</s>}
          </span>
          {part.rating > 0 && (
            <span className="product-card__rating" aria-label={`Rated ${part.rating} out of 5 from ${part.reviews} reviews`}>
              <Star size={14} /> {part.rating.toFixed(1)} <small>({part.reviews})</small>
            </span>
          )}
        </div>
      </div>
    </Link>
    </Tilt>
  );
};

export default React.memo(ProductCard);
