// src/components/Booking/PlaceSearch.js — find a place by name; the caller decides what to do with it.
import React, { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { bookingService } from '../../services/bookingService';
import { useT } from '../../i18n';
import '../../pages/RequestServicePage.scss';

const PlaceSearch = ({ label, onPick }) => {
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
  const pick = (r) => { onPick({ ...r, address: (r.address || r.name).slice(0, 200) }); setQuery(''); };
  return (
    <>
      <div className="book__search">
        <Search size={17} />
        <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setResults(null); }} placeholder={label} aria-label={label} />
        {query.trim().length >= 3 && results === null && <Loader2 className="spin" size={16} />}
      </div>
      {results?.length > 0 && (
        <ul className="book__results">
          {results.map((r) => <li key={r.id}><button type="button" onClick={() => pick(r)}><strong>{r.name}</strong><span>{r.address}</span></button></li>)}
        </ul>
      )}
      {results?.length === 0 && <p className="book__hint">{t('Nothing found. Try the area or a landmark nearby.')}</p>}
    </>
  );
};

export default PlaceSearch;
