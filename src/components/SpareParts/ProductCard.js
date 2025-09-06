// src/components/SpareParts/ProductCard.js

import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShoppingCart, Star } from 'lucide-react';
import Button from '../UI/Button';
import './ProductCard.scss';

const ProductCard = ({ part }) => {
  const isOutOfStock = part.stock === 0;

  return (
    <motion.div 
      className="product-card"
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="card-image-container">
        <img src={part.image} alt={part.name} />
        {/* --- THIS IS THE FIX --- */}
        {/* The className is now a valid JavaScript template literal */}
        <span className={`stock-badge ${isOutOfStock ? 'out-of-stock' : 'in-stock'}`}>
          {isOutOfStock ? 'Out of Stock' : 'In Stock'}
        </span>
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