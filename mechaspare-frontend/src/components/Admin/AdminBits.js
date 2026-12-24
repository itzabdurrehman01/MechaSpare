// src/components/Admin/AdminBits.js — small pieces shared by the admin pages.
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
export const day = (v) => (v ? new Date(v).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const words = (s = '') => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

export const Tabs = ({ value, onChange, options, label }) => (
  <div className="adm-tabs" role="group" aria-label={label}>
    {options.map(([id, text]) => (
      <button key={id} type="button" aria-pressed={value === id} className={value === id ? 'is-on' : ''} onClick={() => onChange(id)}>{text}</button>
    ))}
  </div>
);

export const SearchBox = ({ onSearch, placeholder }) => {
  const [text, setText] = useState('');
  return (
    <form className="adm-search" role="search" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }}>
      <Search size={17} aria-hidden="true" />
      <input type="search" value={text} placeholder={placeholder} aria-label={placeholder} maxLength={100}
        onChange={(e) => { setText(e.target.value); if (!e.target.value) onSearch(''); }} />
    </form>
  );
};

export const Pager = ({ page, pages, onPage }) => (pages > 1 ? (
  <nav className="adm-pager" aria-label="Pages">
    <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft size={18} /> Newer</button>
    <span>Page {page} of {pages}</span>
    <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Older <ChevronRight size={18} /></button>
  </nav>
) : null);

export const Empty = ({ icon: Icon, title, children }) => (
  <div className="empty-state adm-empty"><Icon size={40} /><h3>{title}</h3><p>{children}</p></div>
);

export const Failed = ({ message, onRetry }) => (
  <div className="adm-failed" role="alert">
    <div><strong>Couldn’t load this</strong><p>{message}</p></div>
    <button type="button" className="adm-btn" onClick={onRetry}>Try again</button>
  </div>
);

export const Skeleton = ({ rows = 3 }) => (
  <div className="adm-skeleton" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>
);

// Asks why, in place, instead of a browser pop-up.
export const ReasonForm = ({ label, initial = '', confirm, onConfirm, onCancel, busy }) => {
  const [text, setText] = useState(initial);
  return (
    <form className="adm-reason" onSubmit={(e) => { e.preventDefault(); onConfirm(text.trim()); }}>
      <label>{label}<textarea rows={2} value={text} maxLength={500} autoFocus onChange={(e) => setText(e.target.value)} /></label>
      <div className="adm-actions">
        <button type="submit" className="adm-btn adm-btn--danger" disabled={busy || text.trim().length < 3}>{confirm}</button>
        <button type="button" className="adm-btn" onClick={onCancel}>Go back</button>
      </div>
    </form>
  );
};
