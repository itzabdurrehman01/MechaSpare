// src/pages/SparePartsPage.js

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { sparePartsService } from '../services/sparePartsService';
import FiltersSidebar from '../components/SpareParts/FiltersSidebar';
import ProductCard from '../components/SpareParts/ProductCard';
import { SearchX, Filter, Grid, List } from 'lucide-react';
import Button from '../components/UI/Button';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import ComparisonBar from '../components/SpareParts/ComparisonBar';
import ComparisonModal from '../components/SpareParts/ComparisonModal';
import './SparePartsPage.scss';

const SparePartsPage = () => {
    const [filters, setFilters] = useState({});
    const [sortBy, setSortBy] = useState('createdAt');
    const [spareParts, setSpareParts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [viewMode, setViewMode] = useState('grid');
    const [showFilters, setShowFilters] = useState(false);
    const [isComparisonOpen, setIsComparisonOpen] = useState(false);
    const [pagination, setPagination] = useState({
        current: 1,
        pages: 1,
        total: 0,
        limit: 20
    });

    useEffect(() => {
        const fetchSpareParts = async () => {
            try {
                setLoading(true);
                setError(null);
                
                const apiFilters = {
                    ...filters,
                    page: pagination.current,
                    limit: pagination.limit,
                    sortBy: sortBy === 'popularity' ? 'rating' : sortBy,
                    sortOrder: sortBy === 'price-asc' ? 'asc' : 'desc'
                };

                const response = await sparePartsService.getSpareParts(apiFilters);
                setSpareParts(response.spareParts || []);
                setPagination(response.pagination || pagination);
            } catch (err) {
                setError(err.message);
                console.error('Error fetching spare parts:', err);
            } finally {
                setLoading(false);
            }
        };

        fetchSpareParts();
    }, [filters, sortBy, pagination.current]);

    const handleFilterChange = (newFilters) => {
        setFilters(newFilters);
        setPagination(prev => ({ ...prev, current: 1 }));
    };

    const handlePageChange = (page) => {
        setPagination(prev => ({ ...prev, current: page }));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const clearFilters = () => {
        setFilters({});
        setPagination(prev => ({ ...prev, current: 1 }));
    };

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: 0.05,
                delayChildren: 0.1
            }
        }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: {
            opacity: 1,
            y: 0,
            transition: {
                duration: 0.4,
                ease: "easeOut"
            }
        }
    };

    if (loading) {
        return (
            <div className="spare-parts-page loading">
                <LoadingSpinner />
            </div>
        );
    }

    return (
        <motion.div 
            className="spare-parts-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
        >
            {/* Mobile Filter Toggle */}
            <motion.button
                className="mobile-filter-toggle"
                onClick={() => setShowFilters(!showFilters)}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
            >
                <Filter size={20} />
                Filters
            </motion.button>

            <AnimatePresence>
                {showFilters && (
                    <motion.div
                        className="mobile-filters-overlay"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setShowFilters(false)}
                    >
                        <motion.div
                            className="mobile-filters-sidebar"
                            initial={{ x: '-100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '-100%' }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <FiltersSidebar 
                                filters={filters} 
                                onFilterChange={handleFilterChange} 
                            />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            <FiltersSidebar 
                filters={filters} 
                onFilterChange={handleFilterChange}
                className="desktop-filters"
            />
            
            <motion.div 
                className="product-listing-area"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.5 }}
            >
                <div className="page-header">
                    <div>
                        <h2>Spare Parts</h2>
                        <p className="results-count">
                            {pagination.total} {pagination.total === 1 ? 'part' : 'parts'} found
                        </p>
                    </div>
                    <div className="header-actions">
                        <div className="view-mode-toggle">
                            <button
                                className={viewMode === 'grid' ? 'active' : ''}
                                onClick={() => setViewMode('grid')}
                            >
                                <Grid size={20} />
                            </button>
                            <button
                                className={viewMode === 'list' ? 'active' : ''}
                                onClick={() => setViewMode('list')}
                            >
                                <List size={20} />
                            </button>
                        </div>
                        <div className="sorting-options">
                            <label htmlFor="sort">Sort by:</label>
                            <select 
                                id="sort" 
                                value={sortBy} 
                                onChange={(e) => setSortBy(e.target.value)}
                            >
                                <option value="createdAt">Newest</option>
                                <option value="price-asc">Price: Low to High</option>
                                <option value="price-desc">Price: High to Low</option>
                                <option value="rating">Top Rated</option>
                            </select>
                        </div>
                    </div>
                </div>

                {error && (
                    <motion.div 
                        className="error-message"
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        <p>{error}</p>
                        <Button variant="secondary" onClick={() => window.location.reload()}>
                            Retry
                        </Button>
                    </motion.div>
                )}

                <motion.div 
                    className={`product-grid product-grid--${viewMode}`}
                    variants={containerVariants}
                    initial="hidden"
                    animate="visible"
                >
                    <AnimatePresence mode="wait">
                        {spareParts.length > 0 ? (
                            spareParts.map((part, index) => (
                                <motion.div
                                    key={part._id}
                                    variants={itemVariants}
                                    layout
                                    whileHover={{ y: -5 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <ProductCard part={part} />
                                </motion.div>
                            ))
                        ) : (
                            <motion.div 
                                className="no-results"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.4 }}
                            >
                                <SearchX size={80} />
                                <h3>No Parts Found</h3>
                                <p>We couldn't find any parts matching your criteria. Try adjusting your filters.</p>
                                <Button variant="secondary" onClick={clearFilters}>
                                    Clear All Filters
                                </Button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </motion.div>

                {/* Pagination */}
                {pagination.pages > 1 && (
                    <motion.div 
                        className="pagination"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.3 }}
                    >
                        <Button 
                            variant="secondary" 
                            disabled={pagination.current === 1}
                            onClick={() => handlePageChange(pagination.current - 1)}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            Previous
                        </Button>
                        
                        <span className="page-info">
                            Page {pagination.current} of {pagination.pages} ({pagination.total} total)
                        </span>
                        
                        <Button 
                            variant="secondary" 
                            disabled={pagination.current === pagination.pages}
                            onClick={() => handlePageChange(pagination.current + 1)}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            Next
                        </Button>
                    </motion.div>
                )}
            </motion.div>
            
            <ComparisonBar onCompare={() => setIsComparisonOpen(true)} />
            <ComparisonModal isOpen={isComparisonOpen} onClose={() => setIsComparisonOpen(false)} />
        </motion.div>
    );
};

export default SparePartsPage;
