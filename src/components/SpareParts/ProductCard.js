// src/components/SpareParts/ProductCard.js

import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShoppingCart, Star, GitCompare } from 'lucide-react';
import Button from '../UI/Button';
import { useComparisonStore } from '../../stores/comparisonStore';
import './ProductCard.scss';

const ProductCard = ({ part }) => {
  const isOutOfStock = part.stock === 0;
  const { addToCompare, compareItems } = useComparisonStore();
  const isInCompare = compareItems.some(item => item.id === part.id);

  const handleCompare = (e) => {
    e.preventDefault();
    e.stopPropagation();
    addToCompare(part);
  };

  return (
    <motion.div 
      className="product-card"
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="card-image-container">
        <img src={part.image} alt={part.name} loading="lazy" decoding="async" />
        {/* --- THIS IS THE FIX --- */}
        {/* The className is now a valid JavaScript template literal */}
        <span className={`stock-badge ${isOutOfStock ? 'out-of-stock' : 'in-stock'}`}>
          {isOutOfStock ? 'Out of Stock' : 'In Stock'}
        </span>
        <button 
            className={`compare-btn ${isInCompare ? 'active' : ''}`} 
            onClick={handleCompare}
            title={isInCompare ? "In Comparison" : "Add to Compare"}
            disabled={isInCompare}
        >
            <GitCompare size={18} />
        </button>
      </div>
      <div className="card-content">
        <span className="part-category">{part.category}</span>
        <h3 className="part-name">{part.name}</h3>
        <div className="part-rating">
          <Star size={16} />
          <span>{part.rating} ({part.reviews} reviews)</span>
        </div>
        <div className="part-price">
          <span className="current-price">PKR {part.price.toLocaleString()}</span>
          {part.oldPrice && <span className="old-price">PKR {part.oldPrice.toLocaleString()}</span>}
        </div>
        <Link to={`/spare-parts/${part.id}`}>
          <Button variant="primary" fullWidth disabled={isOutOfStock}>
            <ShoppingCart size={18} /> {isOutOfStock ? 'Unavailable' : 'View Details'}
          </Button>
        </Link>
      </div>
    </motion.div>
  );
};

export default ProductCard;
