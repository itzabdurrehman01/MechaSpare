// src/components/SpareParts/FiltersSidebar.js

import React from 'react';
import { Search, Mic } from 'lucide-react';
import './FiltersSidebar.scss';

// Must match the categories the API accepts (SparePart model enum).
const categories = ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior'];
const companies = ['Honda', 'Toyota', 'Suzuki', 'Kia', 'Hyundai', 'Daihatsu'];

const FiltersSidebar = ({ filters, onFilterChange, className = '' }) => {
  const set = (name, value) => onFilterChange({ ...filters, [name]: value });
  const handleInputChange = (e) => set(e.target.name, e.target.value);
  const hasFilters = Object.values(filters).some((v) => v !== '' && v !== undefined && v !== null);

  const startVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.onresult = (event) => set('searchQuery', event.results[0][0].transcript);
    recognition.start();
  };
  const voiceSupported = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  return (
    <aside className={`filters ${className}`} aria-label="Filter parts">
      <label className="filters__search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          name="searchQuery"
          placeholder="Search parts"
          aria-label="Search parts"
          value={filters.searchQuery || ''}
          onChange={handleInputChange}
        />
        {voiceSupported && (
          <button type="button" className="filters__mic" onClick={startVoiceSearch} aria-label="Search by voice">
            <Mic size={17} />
          </button>
        )}
      </label>

      <fieldset className="filters__group">
        <legend>Category</legend>
        <div className="filters__chips">
          <button
            type="button"
            className={`chip ${!filters.category ? 'is-on' : ''}`}
            onClick={() => set('category', '')}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              type="button"
              key={cat}
              className={`chip ${filters.category === cat ? 'is-on' : ''}`}
              aria-pressed={filters.category === cat}
              onClick={() => set('category', filters.category === cat ? '' : cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="filters__group">
        <legend>Fits</legend>
        <select name="company" value={filters.company || ''} onChange={handleInputChange} aria-label="Vehicle make">
          <option value="">Any make</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </fieldset>

      <fieldset className="filters__group">
        <legend>Price (PKR)</legend>
        <div className="filters__price">
          <input type="number" min="0" name="minPrice" placeholder="Min" aria-label="Minimum price" value={filters.minPrice || ''} onChange={handleInputChange} />
          <span aria-hidden="true">to</span>
          <input type="number" min="0" name="maxPrice" placeholder="Max" aria-label="Maximum price" value={filters.maxPrice || ''} onChange={handleInputChange} />
        </div>
      </fieldset>

      {hasFilters && (
        <button type="button" className="filters__clear" onClick={() => onFilterChange({})}>
          Clear filters
        </button>
      )}
    </aside>
  );
};

export default FiltersSidebar;
