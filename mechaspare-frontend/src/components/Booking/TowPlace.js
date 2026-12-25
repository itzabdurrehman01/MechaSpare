// src/components/Booking/TowPlace.js
// Where the tow truck should take the car: a searched address.
import React, { useEffect, useState } from 'react';
import { Flag, Loader2, Search, X } from 'lucide-react';
import { bookingService } from '../../services/bookingService';
import { useT } from '../../i18n';

const TowPlace = ({ value, onChange }) => {
  const t = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (query.trim().length < 3) { setResults(null); return undefined; }
    let live = true;
    const wait = setTimeout(() => {
      bookingService.searchPlaces(query).then((r) => live && setResults(r)).catch(() => live && setResults([]));
    }, 500);
    return () => { live = false; clearTimeout(wait); };
  }, [query]);

  if (value) {
    return (
      <div className="book__where book__tow-to">
        <Flag size={18} />
        <div><span className="book__label">{t('Take the car to')}</span><strong>{value.address}</strong></div>
        <button type="button" onClick={() => onChange(null)} aria-label={t('Choose another place')}><X size={17} /></button>
      </div>
    );
  }
  const searching = query.trim().length >= 3 && results === null;
  return (
    <>
      <div className="book__search">
        <Search size={17} />
        <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setResults(null); }} placeholder={t('Search a workshop or address')} aria-label={t('Where should the car go?')} />
        {searching && <Loader2 className="spin" size={16} />}
      </div>
      {results?.length > 0 && (
        <ul className="book__results">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => { onChange({ coordinates: r.coordinates, address: (r.address || r.name).slice(0, 200) }); setQuery(''); }}>
                <strong>{r.name}</strong><span>{r.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {results?.length === 0 && <p className="book__hint">{t('Nothing found. Try the area or a landmark nearby.')}</p>}
    </>
  );
};

export default TowPlace;
