// utils/onlinePrices.js
//
// Prices published on Pakistani websites, collected by hand on 25 December 2026.
// The price model starts from these until there are enough real jobs. They are
// advertised or estimated prices, so they count much less than a finished job.
// To refresh them: check the pages in SOURCES, change the numbers and COLLECTED.
const { km } = require('./priceModel');

const COLLECTED = new Date('2026-12-25T00:00:00Z');

const SOURCES = {
  wages: { name: 'Pakistan Bureau of Statistics, November 2026 wages by city', url: 'https://smartconstruction.pk/calculators/labour-wage' },
  m4u: { name: 'Mechanics4U rates by city', url: 'https://mechanics4u.com/services/car-mechanic/karachi/' },
  m4uTow: { name: 'Mechanics4U towing rates by city', url: 'https://mechanics4u.com/services/car-towing/lahore/' },
  autonbolt: { name: 'Auto N Bolt, Karachi', url: 'https://autonbolt.com/2026/02/10/mobile-auto-repair-shop-vs-workshop-cost-comparison-in-karachi/' },
  itfaqKhi: { name: 'Itfaq Recovery, Karachi guide', url: 'https://itfaqrecoveryservice.com/car-towing-service-karachi-guide/' },
  itfaqLhr: { name: 'Itfaq Recovery, DHA Lahore', url: 'https://itfaqrecoveryservice.com/car-towing-service-in-dha-lahore/' },
  fine: { name: 'Fine Towing, Lahore', url: 'https://www.finetowingservice.com/' },
  brothers: { name: 'Tow Brothers, Lahore', url: 'https://towbrother.com/' },
  ibs: { name: 'Islamabad Booking Services', url: 'https://islamabadbookingservices.com/rawalpindi/vehicle-services' }
};

// Daily wages of a mason, a painter and a plumber in each surveyed city: how
// dear skilled work is there. Turbat, Gwadar and Dera Murad Jamali are left out
// (few records), so places near them use the closest city or no change.
const CITIES = {
  Lahore: [31.5497, 74.3436, 2461, 2227, 2037], Karachi: [24.8607, 67.0011, 2485, 1912, 2405], Islamabad: [33.6844, 73.0479, 2769, 2407, 2407],
  Rawalpindi: [33.5651, 73.0169, 2520, 2411, 2405], Faisalabad: [31.4504, 73.135, 2065, 1754, 1766], Multan: [30.1575, 71.5249, 1909, 1520, 1811],
  Peshawar: [34.0151, 71.5249, 2455, 2065, 2500], Quetta: [30.1798, 66.975, 2224, 1864, 1864], Hyderabad: [25.396, 68.3578, 2025, 1864, 2224],
  Gujranwala: [32.1877, 74.1945, 2200, 1800, 1800], Sialkot: [32.4945, 74.5229, 2000, 1800, 1800], Sargodha: [32.0836, 72.6711, 2000, 1800, 2400],
  Attock: [33.766, 72.3609, 2266, 2066, 1963], Sahiwal: [30.6682, 73.1114, 2200, 1500, 1500], Jhang: [31.2781, 72.3317, 2100, 1500, 1500],
  'Dera Ghazi Khan': [30.0489, 70.6455, 2200, 2000, 2000], Vehari: [30.0445, 72.3556, 1800, 1500, 1500], Mianwali: [32.5853, 71.5436, 2000, 1931, 1899],
  Bahawalpur: [29.3956, 71.6836, 1731, 1433, 1466], Bahawalnagar: [29.9984, 73.2527, 1500, 1300, 1000], 'Rahim Yar Khan': [28.4202, 70.2952, 1500, 1200, 1533],
  Nawabshah: [26.2442, 68.41, 1933, 1600, 1783], 'Mirpur Khas': [25.5276, 69.0126, 1500, 1500, 2000], Sukkur: [27.7052, 68.8574, 1864, 1864, 1864],
  Larkana: [27.558, 68.212, 2000, 1631, 1817], Dadu: [26.7319, 67.775, 2000, 1500, 1200], Abbottabad: [34.1688, 73.2215, 2131, 2000, 2000],
  Bannu: [32.9861, 70.6042, 2131, 1864, 2000], 'Dera Ismail Khan': [31.8313, 70.9017, 1664, 1466, 1864], Mingora: [34.7717, 72.36, 2000, 1500, 1600],
  Loralai: [30.3705, 68.598, 2266, 2200, 1931], Khuzdar: [27.8119, 66.611, 2131, 1500, 1500]
};

const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const wage = (city) => mean(CITIES[city].slice(2));
const BIG = mean(['Karachi', 'Lahore', 'Islamabad'].map(wage));
const LEVELS = Object.keys(CITIES).map((c) => ({ at: CITIES[c].slice(0, 2), y: Math.log(wage(c) / BIG) }));
const LABOUR_SHARE = 0.5; // half of a wage difference shows in the price; tools, fuel and parts cost much the same everywhere

/** How a place's usual prices compare with the big cities (1 = the same). */
const cityLevel = (at) => {
  let sum = 0;
  let total = 0.02; // far from every surveyed city, this pulls it back to 1
  for (const c of LEVELS) {
    const d = km(at, c.at);
    const w = Math.exp(-(d * d) / (2 * 20 * 20));
    sum += w * c.y; total += w;
  }
  return Math.exp((LABOUR_SHARE * sum) / total);
};

// [job, city, lowest, highest, source, km for tows]. One number twice = a single price.
const PRICES = [
  ['battery', 'Karachi', 1000, 2500, 'autonbolt'], ['tyre', 'Karachi', 1000, 2500, 'autonbolt'],
  ['brakes', 'Karachi', 1700, 3000, 'autonbolt'], // work 1,000 to 2,000, plus 700 to 1,000 for the visit
  ['battery', 'Karachi', 2300, 2300, 'itfaqKhi'], ['tyre', 'Karachi', 2300, 2300, 'itfaqKhi'], ['fuel', 'Karachi', 2300, 2300, 'itfaqKhi'],
  ['tow', 'Karachi', 3300, 3300, 'itfaqKhi', 10], ['tow', 'Karachi', 4400, 4400, 'itfaqKhi', 20],
  ['tow', 'Lahore', 3500, 3500, 'itfaqLhr', 5], ['tow', 'Lahore', 2500, 4000, 'fine', 5], ['tow', 'Lahore', 9000, 9000, 'brothers', 10],
  ['engine', 'Islamabad', 1500, 1500, 'ibs'], ['engine', 'Rawalpindi', 1500, 1500, 'ibs']
];
// Mechanics4U gives one list and lowers it for smaller cities, so it is one
// opinion repeated, and each line counts less. Work done in the workshop.
const M4U_CITIES = { 1: ['Karachi', 'Lahore', 'Islamabad'], 0.85: ['Rawalpindi', 'Peshawar', 'Faisalabad', 'Multan', 'Gujranwala', 'Sialkot', 'Hyderabad', 'Quetta'], 0.7: ['Sargodha', 'Bahawalpur'] };
const M4U = [['battery', 1000, 2500], ['nostart', 1500, 10000], ['engine', 1500, 4000], ['brakes', 1500, 3500], ['overheat', 3000, 12000], ['electrical', 3000, 8000], ['tow', 2500, 6000, 10]];

/** Everything above as { job, at, price, km, weight, source }. */
const list = () => [
  ...PRICES.map(([job, city, low, high, source, distance]) => ({ job, city, at: CITIES[city].slice(0, 2), low, high, price: Math.sqrt(low * high), km: distance, weight: 0.5, source })),
  ...Object.entries(M4U_CITIES).flatMap(([times, cities]) => cities.flatMap((city) => M4U.map(([job, low, high, distance]) => ({
    job, city, at: CITIES[city].slice(0, 2), low: low * times, high: high * times, price: Math.sqrt(low * high) * times, km: distance, weight: 0.2, source: job === 'tow' || job === 'battery' ? 'm4uTow' : 'm4u'
  }))))
];

module.exports = { COLLECTED, SOURCES, CITIES, cityLevel, list };
