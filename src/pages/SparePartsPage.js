// src/pages/SparePartsPage.js

import React, { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { mockParts } from '../utils/mockSpareParts';
import FiltersSidebar from '../components/SpareParts/FiltersSidebar';
import ProductCard from '../components/SpareParts/ProductCard';
import { SearchX } from 'lucide-react';
import Button from '../components/UI/Button';
import './SparePartsPage.scss';

const SparePartsPage = () => {
    const [filters, setFilters] = useState({});
    const [sortBy, setSortBy] = useState('popularity');

    // This logic is correct and remains unchanged
    const filteredAndSortedParts = useMemo(() => {
        let parts = mockParts.filter(part => {
            const { searchQuery, category, company, minPrice, maxPrice } = filters;
            if (searchQuery && !part.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            if (category && part.category !== category) return false;
            if (company && part.company !== company) return false;
            if (minPrice && part.price < minPrice) return false;
            if (maxPrice && part.price > maxPrice) return false;
            return true;
        });
        
        if (sortBy === 'price-asc') parts.sort((a, b) => a.price - b.price);
        if (sortBy === 'price-desc') parts.sort((a, b) => b.price - a.price);
        if (sortBy === 'rating') parts.sort((a, b) => b.rating - a.rating);

        return parts;
    }, [filters, sortBy]);

    return (
        <div className="spare-parts-page">
            <FiltersSidebar filters={filters} onFilterChange={setFilters} />
            
            {/* --- THIS IS THE FIX --- */}
            {/* The broken inner <main> tag is gone. This is now a simple <div> */}
            <div className="product-listing-area">
                <div className="page-header">
                    <h2>Spare Parts</h2>
                    <div className="sorting-options">
                        <label htmlFor="sort">Sort by:</label>
                        <select id="sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                            <option value="popularity">Popularity</option>
                            <option value="price-asc">Price: Low to High</option>
                            <option value="price-desc">Price: High to Low</option>
                            <option value="rating">Top Rated</option>
                        </select>
                    </div>
                </div>

                <div className="product-grid">
                    <AnimatePresence>
                        {filteredAndSortedParts.length > 0 ? (
                            filteredAndSortedParts.map(part => <ProductCard key={part.id} part={part} />)
                        ) : (
                            <div className="no-results">
                                <SearchX size={80} />
                                <h3>No Parts Found</h3>
                                <p>We couldn't find any parts matching your criteria. Try adjusting your filters.</p>
                                <Button variant="secondary" onClick={() => setFilters({})}>Clear All Filters</Button>
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};

export default SparePartsPage;