// src/components/SpareParts/FiltersSidebar.js

import React from 'react';
import { Search, Mic } from 'lucide-react';
import './FiltersSidebar.scss';
import { useT } from '../../i18n';

// Categories are picked with the tiles above the list (Cards/CategoryTiles).
const companies = ['Honda', 'Toyota', 'Suzuki', 'Kia', 'Hyundai', 'Daihatsu'];

const FiltersSidebar = ({ filters, onFilterChange, className = '' }) => {
  const t = useT();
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
    <aside className={`filters ${className}`} aria-label={t('Filter parts')}>
      <label className="filters__search">
        <Search size={18} aria-hidden="true" />
        <input
          type="search"
          name="searchQuery"
          placeholder={t('Search parts')}
          aria-label={t('Search parts')}
          value={filters.searchQuery || ''}
          onChange={handleInputChange}
        />
        {voiceSupported && (
          <button type="button" className="filters__mic" onClick={startVoiceSearch} aria-label={t('Search by voice')}>
            <Mic size={17} />
          </button>
        )}
      </label>

      <fieldset className="filters__group">
        <legend>{t('Fits')}</legend>
        <select name="company" value={filters.company || ''} onChange={handleInputChange} aria-label={t('Vehicle make')}>
          <option value="">{t('Any make')}</option>
          {companies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </fieldset>

      <fieldset className="filters__group">
        <legend>{t('Price (PKR)')}</legend>
        <div className="filters__price">
          <input type="number" min="0" name="minPrice" placeholder={t('Min')} aria-label={t('Minimum price')} value={filters.minPrice || ''} onChange={handleInputChange} />
          <span aria-hidden="true">{t('to')}</span>
          <input type="number" min="0" name="maxPrice" placeholder={t('Max')} aria-label={t('Maximum price')} value={filters.maxPrice || ''} onChange={handleInputChange} />
        </div>
      </fieldset>

      {hasFilters && (
        <button type="button" className="filters__clear" onClick={() => onFilterChange({})}>
          {t('Clear filters')}
        </button>
      )}
    </aside>
  );
};

export default FiltersSidebar;
