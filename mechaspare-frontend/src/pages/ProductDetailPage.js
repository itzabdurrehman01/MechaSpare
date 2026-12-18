// src/pages/ProductDetailPage.js

import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Star, CheckCircle, Package, Truck, Heart } from 'lucide-react';
import { sparePartsService } from '../services/sparePartsService';
import Button from '../components/UI/Button';
import './ProductDetailPage.scss';
import { useToast } from '../contexts/ToastContext';
import { useCartStore } from '../stores/cartStore';
import { useWishlistStore } from '../stores/wishlistStore';

const ProductDetailPage = () => {
  const { partId } = useParams();
  const [part, setPart] = useState(undefined);
  const [mainImage, setMainImage] = useState('');

  // --- THIS IS THE FIX ---
  // All hooks are called here at the top level, unconditionally.
  const { showToast } = useToast();
  const addToCart = useCartStore((state) => state.addToCart);
  const toggleCart = useCartStore((state) => state.toggleCart);
  const { addToWishlist, removeFromWishlist, items: wishlistItems } = useWishlistStore();

  useEffect(() => {
    const fetchPart = async () => {
      try {
        const fetched = await sparePartsService.getSparePartById(partId);
        setPart(fetched);
        setMainImage(fetched.images?.[0] || '');
      } catch (e) {
        setPart(null);
      }
    };
    fetchPart();
  }, [partId]);

  // The check for the part happens AFTER all hooks have been called.
  if (part === undefined) {
    return <div className="product-detail-page"><p>Loading...</p></div>;
  }
  if (part === null) {
    return <div className="product-detail-page"><h2>Part not found</h2><p>This part may have been removed.</p></div>;
  }

  // This logic now safely runs after the hooks and the early return.
  const partIdForCompare = part.id || part._id;
  const isWishlisted = wishlistItems.some(item => (item.id || item._id) === partIdForCompare);

  const handleToggleWishlist = () => {
    if (isWishlisted) {
      removeFromWishlist(partIdForCompare);
      showToast(`${part.name} removed from wishlist!`, 'info');
    } else {
      addToWishlist({ ...part, id: partIdForCompare });
      showToast(`${part.name} added to wishlist!`, 'success');
    }
  };

  const inStock = part.stock > 0;
  // specifications may be a {key: value} object or [{label, value}]; compatibility is [{make, model, year}].
  const specifications = Array.isArray(part.specifications)
    ? part.specifications.map((s) => [s.label || s.name, s.value])
    : Object.entries(part.specifications || {});
  const compatibility = Array.isArray(part.compatibility) ? part.compatibility : [];

  const handleAddToCart = async () => {
    try {
      await addToCart({ ...part, id: partIdForCompare });
      showToast(`${part.name} added to cart!`, 'success');
      toggleCart();
    } catch (error) {
      showToast(error.message || 'Could not add to cart', 'error');
    }
  };

  return (
    <div className="product-detail-page">
      <div className="product-layout">
        <div className="product-gallery">
          <motion.div className="main-image-wrapper" layout>
            <img src={mainImage} alt={part.name} loading="lazy" decoding="async" />
          </motion.div>
          <div className="thumbnail-wrapper">
            {part.images.map((img, index) => (
              <div 
                key={index}
                className={`thumbnail ${img === mainImage ? 'active' : ''}`}
                onClick={() => setMainImage(img)}
              >
                <img src={img} alt={`${part.name} thumbnail ${index + 1}`} loading="lazy" decoding="async" />
              </div>
            ))}
          </div>
        </div>
        <div className="product-info">
          <h1 className="product-title">{part.name}</h1>
          <div className="product-meta">
            <span>Brand: <strong>{part.brand}</strong></span>
            <span>Part #: {part.partNumber}</span>
          </div>
          <div className="product-rating">
            <Star size={18} />
            <span>{part.rating} ({part.reviews} reviews)</span>
          </div>
          <div className="product-price">
            <span className="current-price">PKR {part.price.toLocaleString()}</span>
            {part.oldPrice && <span className="old-price">PKR {part.oldPrice.toLocaleString()}</span>}
          </div>
          <div className="product-description">
            <p>{part.description}</p>
          </div>
          <div className="action-buttons">
            <Button variant="primary" size="large" onClick={handleAddToCart} disabled={!inStock}>{inStock ? 'Add to Cart' : 'Out of Stock'}</Button>
            <Button variant="outline" size="large" onClick={handleToggleWishlist}>
              <Heart className={isWishlisted ? 'wishlisted' : ''} />
              {isWishlisted ? 'Saved' : 'Add to Wishlist'}
            </Button>
          </div>
          <div className="info-box">
            <div className="info-item"><CheckCircle size={18} /><span>{inStock ? <><strong>In Stock</strong> - {part.stock} items left</> : <strong>Currently out of stock</strong>}</span></div>
            <div className="info-item"><Truck size={18} /><span><strong>Fast Delivery</strong> - 1-3 business days</span></div>
            <div className="info-item"><Package size={18} /><span><strong>Genuine Part</strong> - OEM Certified</span></div>
          </div>
        </div>
      </div>
      <div className="product-additional-details">
        <div className="details-section">
          <h3>Specifications</h3>
          <ul>
            {specifications.length === 0 && <li>No specifications listed.</li>}
            {specifications.map(([label, value]) => <li key={label}><strong>{label}:</strong> {String(value)}</li>)}
          </ul>
        </div>
        <div className="details-section">
          <h3>Vehicle Compatibility</h3>
          <ul>
            {compatibility.length === 0 && <li>Universal fit / not specified.</li>}
            {compatibility.map((v, i) => (
              <li key={v._id || i}>{typeof v === 'string' ? v : [v.make, v.model, v.year && `(${v.year})`].filter(Boolean).join(' ')}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
