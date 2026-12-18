// src/components/SpareParts/FiltersSidebar.js

import React from 'react';
import { Search, Mic } from 'lucide-react';
import Button from '../UI/Button';
import './FiltersSidebar.scss';

// Mock data for filters
const companies = ['Honda', 'Toyota', 'Suzuki'];
const categories = ['Engine', 'Electrical', 'Suspension', 'Body Parts', 'Tyres'];

const FiltersSidebar = ({ filters, onFilterChange }) => {
  const handleInputChange = (e) => {
    onFilterChange({ ...filters, [e.target.name]: e.target.value });
  };

  const startVoiceSearch = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice search is not supported in this browser.");
      return;
    }
    
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      onFilterChange({ ...filters, searchQuery: transcript });
    };
    recognition.onerror = (event) => {
        console.error("Voice search error", event);
    }
    recognition.start();
  };

  return (
    <aside className="filters-sidebar">
      <div className="filter-group">
        <div className="input-group search-group">
          <Search className="search-icon" />
          <input 
            type="text" 
            name="searchQuery"
            placeholder="Search by part name..." 
            value={filters.searchQuery || ''}
            onChange={handleInputChange}
          />
          <Mic 
            className="mic-icon" 
            onClick={startVoiceSearch} 
            size={18} 
            style={{ cursor: 'pointer', marginLeft: '5px' }} 
            title="Voice Search"
          />
        </div>
      </div>
      
      <div className="filter-group">
        <h4>Category</h4>
        <select name="category" value={filters.category || ''} onChange={handleInputChange}>
          <option value="">All Categories</option>
          {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
        </select>
      </div>

      <div className="filter-group">
        <h4>Vehicle Company</h4>
        <select name="company" value={filters.company || ''} onChange={handleInputChange}>
          <option value="">All Companies</option>
          {companies.map(comp => <option key={comp} value={comp}>{comp}</option>)}
        </select>
      </div>
      
      <div className="filter-group">
        <h4>Price Range</h4>
        <div className="price-inputs">
          <input 
            type="number" 
            name="minPrice"
            placeholder="Min" 
            value={filters.minPrice || ''}
            onChange={handleInputChange}
          />
          <span>-</span>
          <input 
            type="number" 
            name="maxPrice"
            placeholder="Max" 
            value={filters.maxPrice || ''}
            onChange={handleInputChange}
          />
        </div>
      </div>

      <Button variant="secondary" fullWidth onClick={() => onFilterChange({})}>
        Clear All Filters
      </Button>
    </aside>
  );
};

export default FiltersSidebar;