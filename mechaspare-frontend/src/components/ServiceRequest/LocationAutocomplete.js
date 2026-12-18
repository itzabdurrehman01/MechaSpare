// src/components/ServiceRequest/LocationAutocomplete.js

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { locationService } from '../../services/locationService';
import { Search, Loader } from 'lucide-react';
import './LocationAutocomplete.scss';

const LocationAutocomplete = ({ onLocationSelect }) => {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const fetchSuggestions = async () => {
      if (query.length < 3) {
        setSuggestions([]);
        return;
      }
      setIsLoading(true);
      const results = await locationService.getAddressSuggestions(query);
      setSuggestions(results);
      setIsLoading(false);
    };

    const timer = setTimeout(() => {
      fetchSuggestions();
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelect = (suggestion) => {
    setQuery(suggestion.address);
    setSuggestions([]);
    onLocationSelect(suggestion.coords);
  };

  return (
    <div className="location-autocomplete">
      <div className="input-group">
        <Search size={20} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter an address or landmark..."
        />
        {isLoading && <Loader className="spinner" size={20} />}
      </div>
      <AnimatePresence>
        {suggestions.length > 0 && (
          <motion.ul
            className="suggestions-list"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            {suggestions.map((s) => (
              <li key={s.id} onClick={() => handleSelect(s)}>
                {s.address}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
};

// --- THIS LINE IS THE MOST IMPORTANT PART ---
// It makes the component available for other files to import.
export default LocationAutocomplete;