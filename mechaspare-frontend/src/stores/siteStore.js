// src/stores/siteStore.js
// Contact details the admin sets in Settings. Kept from the last visit, so they
// show straight away; empty ones are hidden and people use the message form.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../services/apiService';
import { SITE } from '../config/site';

const digits = (n) => n.replace(/\D/g, '').replace(/^0(?=3\d{9}$)/, '92'); // 0300… is +92 300…

const useSiteStore = create(persist((set) => ({
  contact: { phone: '', whatsapp: '', email: '', hours: '' },
  load: async () => {
    try {
      const { data } = await api.get('/settings/public');
      if (data.contact) set({ contact: data.contact });
    } catch { /* keep the last known details */ }
  },
}), { name: 'mechaspare-site', partialize: ({ contact }) => ({ contact }) }));

let asked = false;
/** Load the details once per visit. */
export const loadSite = (force = false) => {
  if (asked && !force) return;
  asked = true;
  useSiteStore.getState().load();
};

/** The site's fixed details plus the admin's contact details. */
export const useSite = () => {
  const { phone, whatsapp, email, hours } = useSiteStore((s) => s.contact);
  return {
    ...SITE,
    supportPhone: phone,
    supportPhoneHref: phone && `tel:+${digits(phone)}`,
    whatsappHref: whatsapp && `https://wa.me/${digits(whatsapp)}`,
    supportEmail: email,
    hours: hours || SITE.hours,
  };
};
