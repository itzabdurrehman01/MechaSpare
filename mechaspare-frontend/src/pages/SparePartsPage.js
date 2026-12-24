// src/pages/SparePartsPage.js

import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal, X, SearchX } from 'lucide-react';
import { sparePartsService } from '../services/sparePartsService';
import FiltersSidebar from '../components/SpareParts/FiltersSidebar';
import ProductCard from '../components/SpareParts/ProductCard';
import Button from '../components/UI/Button';
import CategoryTiles from '../components/Cards/CategoryTiles';
import ComparisonBar from '../components/SpareParts/ComparisonBar';
import ComparisonModal from '../components/SpareParts/ComparisonModal';
import './SparePartsPage.scss';

const PAGE_SIZE = 12;

// Wait until typing pauses before hitting the API.
const useDebounced = (value, delay) => {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
};

const SkeletonGrid = () => (
  <div className="parts-grid" aria-hidden="true">
    {Array.from({ length: 6 }, (_, i) => <div key={i} className="parts-skeleton" />)}
  </div>
);

const SparePartsPage = () => {
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState(() => {
    const initial = {};
    if (searchParams.get('category')) initial.category = searchParams.get('category');
    if (searchParams.get('q')) initial.searchQuery = searchParams.get('q');
    return initial;
  });
  const [sortBy, setSortBy] = useState('createdAt');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ spareParts: [], pagination: { pages: 1, total: 0 } });
  const [status, setStatus] = useState('loading'); // loading | refreshing | ready | error
  const [error, setError] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const debouncedFilters = useDebounced(filters, 300);
  const requestId = useRef(0);

  useEffect(() => {
    const id = ++requestId.current;
    setStatus((s) => (s === 'loading' ? 'loading' : 'refreshing'));
    sparePartsService
      .getSpareParts({ ...debouncedFilters, sortBy, page, limit: PAGE_SIZE })
      .then((data) => {
        if (id !== requestId.current) return; // a newer request has started
        setResult({ spareParts: data.spareParts || [], pagination: data.pagination || { pages: 1, total: 0 } });
        setError(null);
        setStatus('ready');
      })
      .catch((err) => {
        if (id !== requestId.current) return;
        setError(err.message);
        setStatus('error');
      });
  }, [debouncedFilters, sortBy, page]);

  const handleFilterChange = (next) => { setFilters(next); setPage(1); };
  const goToPage = (p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const { spareParts, pagination } = result;
  const total = pagination.total || 0;

  return (
    <div className="shop">
      <header className="shop__head">
        <div>
          <h1>Spare parts</h1>
          <p>Genuine parts for Suzuki, Toyota, Honda and more. Delivered across Pakistan, cash on delivery.</p>
        </div>
      </header>

      <CategoryTiles active={filters.category} onPick={(category) => handleFilterChange({ ...filters, category })} />

      <div className="shop__layout">
        <FiltersSidebar filters={filters} onFilterChange={handleFilterChange} className="shop__filters" />

        <section className="shop__results" aria-live="polite" aria-busy={status !== 'ready'}>
          <div className="shop__toolbar">
            <p className="shop__count">
              {status === 'loading' ? 'Loading parts…' : `${total} ${total === 1 ? 'part' : 'parts'}`}
            </p>
            <div className="shop__tools">
              <button type="button" className="shop__filter-btn" onClick={() => setShowFilters(true)}>
                <SlidersHorizontal size={18} /> Filters
              </button>
              <label className="shop__sort">
                <span>Sort</span>
                <select value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(1); }}>
                  <option value="createdAt">Newest</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                  <option value="rating">Top rated</option>
                </select>
              </label>
            </div>
          </div>

          {status === 'error' && (
            <div className="shop__error" role="alert">
              <p>Couldn't load parts: {error}</p>
              <Button variant="secondary" onClick={() => setFilters({ ...filters })}>Try again</Button>
            </div>
          )}

          {status === 'loading' ? (
            <SkeletonGrid />
          ) : spareParts.length > 0 ? (
            <div className={`parts-grid ${status === 'refreshing' ? 'is-refreshing' : ''}`}>
              {spareParts.map((part) => <ProductCard key={part.id} part={part} />)}
            </div>
          ) : status !== 'error' && (
            <div className="shop__empty">
              <SearchX size={48} />
              <h2>No parts match these filters</h2>
              <p>Try a different category or a wider price range.</p>
              <Button variant="secondary" onClick={() => handleFilterChange({})}>Clear filters</Button>
            </div>
          )}

          {pagination.pages > 1 && (
            <nav className="shop__pager" aria-label="Pages">
              <Button variant="secondary" disabled={page === 1} onClick={() => goToPage(page - 1)}>Previous</Button>
              <span>Page {page} of {pagination.pages}</span>
              <Button variant="secondary" disabled={page === pagination.pages} onClick={() => goToPage(page + 1)}>Next</Button>
            </nav>
          )}
        </section>
      </div>

      {/* Mobile filter drawer */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            className="shop__drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowFilters(false)}
          >
            <motion.div
              className="shop__drawer"
              role="dialog"
              aria-label="Filters"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'tween', duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shop__drawer-head">
                <h2>Filters</h2>
                <button type="button" className="icon-btn" aria-label="Close filters" onClick={() => setShowFilters(false)}><X size={20} /></button>
              </div>
              <FiltersSidebar filters={filters} onFilterChange={handleFilterChange} />
              <Button fullWidth onClick={() => setShowFilters(false)}>Show {total} parts</Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ComparisonBar onCompare={() => setIsComparisonOpen(true)} />
      <ComparisonModal isOpen={isComparisonOpen} onClose={() => setIsComparisonOpen(false)} />
    </div>
  );
};

export default SparePartsPage;
