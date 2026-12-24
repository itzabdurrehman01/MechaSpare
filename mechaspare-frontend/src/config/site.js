// src/config/site.js
// Contact details shown across the site. Leave a phone number or email empty to
// hide it: customers are sent to the message form on the Help page instead.
const PHONE = ''; // e.g. '+92 3xx xxxxxxx'
const WHATSAPP = ''; // same format; empty hides the WhatsApp link

const digits = (n) => n.replace(/\D/g, '');

export const SITE = {
  name: 'MechaSpare',
  supportEmail: '',
  supportPhone: PHONE,
  supportPhoneHref: PHONE && `tel:+${digits(PHONE)}`,
  whatsappHref: WHATSAPP && `https://wa.me/${digits(WHATSAPP)}`,
  androidApp: 'https://github.com/itzabdurrehman01/MechaSpare/releases/download/android-v1.0/MechaSpare-android.apk',
  city: 'Islamabad, Pakistan',
  hours: 'Every day, 8am to 10pm',
};
