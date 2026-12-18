// src/pages/WishlistPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { useWishlistStore } from '../stores/wishlistStore';
import ProductCard from '../components/SpareParts/ProductCard';
import Button from '../components/UI/Button';
import { Heart } from 'lucide-react';
import './WishlistPage.scss';

const WishlistPage = () => {
    const { items: wishlistItems } = useWishlistStore();

    return (
        <div className="wishlist-page">
            <div className="page-header">
                <h2>My Wishlist</h2>
                <p>Your saved parts for future reference and purchase.</p>
            </div>

            {wishlistItems.length > 0 ? (
                <div className="product-grid">
                    {wishlistItems.map(part => <ProductCard key={part.id} part={part} />)}
                </div>
            ) : (
                <div className="empty-state">
                    <Heart size={80} className="empty-icon" />
                    <h3>Your Wishlist is Empty</h3>
                    <p>Browse our spare parts marketplace to find and save items you like.</p>
                    <Link to="/spare-parts"><Button size="large">Browse Parts</Button></Link>
                </div>
            )}
        </div>
    );
};

export default WishlistPage;