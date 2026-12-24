// src/components/Admin/AdminShopDetails.js
// Contact details shown on the site, and the accounts customers can send transfers to.
import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { loadSite } from '../../stores/siteStore';

const useSave = (onSaved) => {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const save = async (payload, message) => {
    setBusy(true);
    try {
      onSaved((await api.put('/admin/settings', payload)).data.settings);
      loadSite(true);
      showToast(message, 'success');
    } catch (err) {
      showToast(err.response?.data?.errors?.[0]?.msg || err.response?.data?.message || 'Could not save', 'error');
    } finally { setBusy(false); }
  };
  return [busy, save];
};

const CONTACT = [
  ['supportPhone', 'Phone number', { type: 'tel', placeholder: '+92 300 1234567', maxLength: 20 }],
  ['supportWhatsapp', 'WhatsApp number', { type: 'tel', placeholder: '+92 300 1234567', maxLength: 20 }],
  ['supportEmail', 'Email address', { type: 'email', maxLength: 100 }],
  ['supportHours', 'Opening hours', { placeholder: 'Every day, 8am to 10pm', maxLength: 60 }],
];

export const ContactPanel = ({ settings, onSaved }) => {
  const [form, setForm] = useState(() => Object.fromEntries(CONTACT.map(([k]) => [k, settings[k] || ''])));
  const [busy, save] = useSave(onSaved);
  return (
    <section className="admin-tool adm-safety">
      <h2>Contact details</h2>
      <p className="admin-tool__muted">Everyone who visits the site can see these. Leave one empty to hide it.</p>
      <form className="adm-form" onSubmit={(e) => { e.preventDefault(); save(form, 'Contact details saved'); }}>
        {CONTACT.map(([k, label, props]) => (
          <label key={k} className="adm-field"><span>{label}</span><input {...props} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>
        ))}
        <div className="adm-actions adm-field--wide"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Saving…' : 'Save contact details'}</button></div>
      </form>
    </section>
  );
};

const EMPTY = { method: '', title: '', number: '' };
export const TransferAccountsPanel = ({ settings, onSaved }) => {
  const [rows, setRows] = useState(() => settings.transferAccounts || []);
  const [busy, save] = useSave(onSaved);
  const set = (i, k, v) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  return (
    <section className="admin-tool adm-safety">
      <h2>Payment by transfer</h2>
      <p className="admin-tool__muted">Add your bank, JazzCash or Easypaisa account and customers can pay for parts by sending money to it. You check that it arrived before the order ships. With no account here, the option is hidden.</p>
      <form className="adm-accounts" onSubmit={(e) => { e.preventDefault(); save({ transferAccounts: rows }, 'Accounts saved'); }}>
        {rows.map((r, i) => (
          <fieldset key={i} className="adm-form">
            <legend>Account {i + 1}</legend>
            <label className="adm-field"><span>Bank or wallet</span><input value={r.method} onChange={(e) => set(i, 'method', e.target.value)} placeholder="JazzCash" minLength={2} maxLength={40} required /></label>
            <label className="adm-field"><span>Name on the account</span><input value={r.title} onChange={(e) => set(i, 'title', e.target.value)} minLength={2} maxLength={60} required /></label>
            <label className="adm-field"><span>Account number</span><input value={r.number} onChange={(e) => set(i, 'number', e.target.value)} minLength={6} maxLength={40} required autoComplete="off" dir="ltr" /></label>
            <button type="button" className="adm-btn" onClick={() => setRows(rows.filter((_, n) => n !== i))} aria-label={`Remove account ${i + 1}`}><Trash2 size={16} /> Remove</button>
          </fieldset>
        ))}
        <div className="adm-actions">
          {rows.length < 5 && <button type="button" className="adm-btn" onClick={() => setRows([...rows, EMPTY])}><Plus size={16} /> Add an account</button>}
          <button type="submit" className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Saving…' : 'Save accounts'}</button>
        </div>
      </form>
    </section>
  );
};
