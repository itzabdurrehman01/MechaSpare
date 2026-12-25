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
  shop: { returnDays: 7, shippingFee: null, freeShippingOver: 0 }, // for parts
  prices: null, // { fixedJobs, fittingPrice, tow }, always fresh from the server
  load: async () => {
    try {
      const { data } = await api.get('/settings/public');
      if (data.contact) set({ contact: data.contact });
      if (data.returnDays != null) set({ shop: { returnDays: data.returnDays, shippingFee: data.shippingFee, freeShippingOver: data.freeShippingOver } });
      if (data.fixedJobs) set({ prices: { fixedJobs: data.fixedJobs, fittingPrice: data.fittingPrice, tow: data.tow, jobsOff: data.jobsOff || [], visitFee: data.visitFee, travelFee: data.travelFee } });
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

/** Set prices and tow prices, or null while they load. */
export const usePrices = () => useSiteStore((s) => s.prices);

/** Delivery fee and how long parts can be returned. */
export const useShop = () => useSiteStore((s) => s.shop);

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
