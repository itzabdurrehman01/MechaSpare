// src/pages/WishlistPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { useWishlistStore } from '../stores/wishlistStore';
import ProductCard from '../components/SpareParts/ProductCard';
import Button from '../components/UI/Button';
import { Heart } from 'lucide-react';
import './SparePartsPage.scss';
import './WishlistPage.scss';

const WishlistPage = () => {
    const { items: wishlistItems } = useWishlistStore();

    return (
        <div className="wishlist-page">
            <header className="page-head">
                <h1>Saved parts</h1>
                <p>Parts you’ve saved to buy later. They stay here until you remove them.</p>
            </header>

            {wishlistItems.length > 0 ? (
                <div className="parts-grid">
                    {wishlistItems.map(part => <ProductCard key={part.id} part={part} />)}
                </div>
            ) : (
                <div className="empty-state">
                    <Heart size={80} className="empty-icon" />
                    <h3>Nothing saved yet</h3>
                    <p>Tap Save on any part to keep it here for later.</p>
                    <Link to="/spare-parts"><Button size="large">Browse spare parts</Button></Link>
                </div>
            )}
        </div>
    );
};

export default WishlistPage;