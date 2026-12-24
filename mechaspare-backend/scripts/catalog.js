// scripts/catalog.js
// Sample catalogue shared by the seed scripts.

const slugify = (name) => name.toLowerCase().replace(/\//g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const buildSpareParts = () => {
const spareParts = [
    {
      name: 'Engine Oil Filter',
      partNumber: 'EOF-001',
      category: 'Engine',
      brand: 'Toyota',
      company: 'Toyota',
      description: 'High-quality engine oil filter for Toyota vehicles. Provides excellent filtration and extends engine life.',
      price: 1200,
      oldPrice: 1500,
      stock: 15,
      minStock: 5,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Oil+Filter', alt: 'Engine Oil Filter', isPrimary: true }
      ],
      specifications: [
        { label: 'Material', value: 'Synthetic Fiber' },
        { label: 'Compatibility', value: 'Toyota Corolla 2015-2022' },
        { label: 'Warranty', value: '6 Months' }
      ],
      compatibility: [
        { make: 'Toyota', model: 'Corolla', year: '2015-2022' },
        { make: 'Toyota', model: 'Camry', year: '2018-2022' }
      ],
      rating: { average: 4.8, count: 120 },
      tags: ['engine', 'oil', 'filter', 'toyota'],
      isActive: true,
      isFeatured: true
    },
    {
      name: 'Brake Pads (Front)',
      partNumber: 'BPF-002',
      category: 'Brakes',
      brand: 'Honda',
      company: 'Honda',
      description: 'Premium ceramic brake pads for Honda vehicles. Superior stopping power and low dust generation.',
      price: 3500,
      stock: 8,
      minStock: 3,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Brake+Pads', alt: 'Brake Pads', isPrimary: true }
      ],
      specifications: [
        { label: 'Material', value: 'Ceramic' },
        { label: 'Position', value: 'Front Axle' },
        { label: 'Warranty', value: '1 Year' }
      ],
      compatibility: [
        { make: 'Honda', model: 'Civic', year: '2018-2022' },
        { make: 'Honda', model: 'City', year: '2019-2023' }
      ],
      rating: { average: 4.7, count: 95 },
      tags: ['brakes', 'pads', 'ceramic', 'honda'],
      isActive: true,
      isFeatured: true
    },
    {
      name: 'Spark Plugs (Set of 4)',
      partNumber: 'SP4-003',
      category: 'Engine',
      brand: 'Suzuki',
      company: 'Suzuki',
      description: 'Iridium spark plugs for Suzuki vehicles. Improved fuel efficiency and engine performance.',
      price: 2200,
      stock: 25,
      minStock: 10,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Spark+Plugs', alt: 'Spark Plugs', isPrimary: true }
      ],
      specifications: [
        { label: 'Material', value: 'Iridium' },
        { label: 'Quantity', value: '4 Pieces' },
        { label: 'Warranty', value: '2 Years' }
      ],
      compatibility: [
        { make: 'Suzuki', model: 'Swift', year: '2017-2022' },
        { make: 'Suzuki', model: 'Cultus', year: '2018-2022' }
      ],
      rating: { average: 4.9, count: 210 },
      tags: ['spark', 'plugs', 'iridium', 'suzuki'],
      isActive: true,
      isFeatured: false
    },
    {
      name: 'Air Filter',
      partNumber: 'AF-004',
      category: 'Engine',
      brand: 'Toyota',
      company: 'Toyota',
      description: 'High-flow air filter for Toyota vehicles. Better air intake and engine performance.',
      price: 900,
      stock: 0,
      minStock: 5,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Air+Filter', alt: 'Air Filter', isPrimary: true }
      ],
      specifications: [
        { label: 'Type', value: 'High Flow' },
        { label: 'Material', value: 'Cotton Gauze' },
        { label: 'Warranty', value: '6 Months' }
      ],
      compatibility: [
        { make: 'Toyota', model: 'Corolla', year: '2015-2022' }
      ],
      rating: { average: 4.5, count: 78 },
      tags: ['air', 'filter', 'toyota'],
      isActive: true,
      isFeatured: false
    },
    {
      name: 'Headlight Bulb',
      partNumber: 'HLB-005',
      category: 'Electrical',
      brand: 'Honda',
      company: 'Honda',
      description: 'LED headlight bulb for Honda vehicles. Bright white light with long lifespan.',
      price: 800,
      stock: 50,
      minStock: 10,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Headlight', alt: 'Headlight Bulb', isPrimary: true }
      ],
      specifications: [
        { label: 'Type', value: 'LED' },
        { label: 'Color', value: 'White' },
        { label: 'Warranty', value: '1 Year' }
      ],
      compatibility: [
        { make: 'Honda', model: 'Civic', year: '2018-2022' },
        { make: 'Honda', model: 'City', year: '2019-2023' }
      ],
      rating: { average: 4.6, count: 150 },
      tags: ['headlight', 'led', 'bulb', 'honda'],
      isActive: true,
      isFeatured: false
    },
    {
      name: 'Alloy Rims 15-inch',
      partNumber: 'AR15-006',
      category: 'Tyres',
      brand: 'Suzuki',
      company: 'Suzuki',
      description: 'Premium alloy rims for Suzuki vehicles. Lightweight and stylish design.',
      price: 25000,
      stock: 5,
      minStock: 2,
      images: [
        { url: 'https://via.placeholder.com/300x300.png?text=Alloy+Rims', alt: 'Alloy Rims', isPrimary: true }
      ],
      specifications: [
        { label: 'Size', value: '15 inch' },
        { label: 'Material', value: 'Aluminum Alloy' },
        { label: 'Warranty', value: '2 Years' }
      ],
      compatibility: [
        { make: 'Suzuki', model: 'Swift', year: '2017-2022' },
        { make: 'Suzuki', model: 'Cultus', year: '2018-2022' }
      ],
      rating: { average: 4.9, count: 45 },
      tags: ['alloy', 'rims', 'wheels', 'suzuki'],
      isActive: true,
      isFeatured: true
    }
  ];
  
  
  // More catalogue entries with full details.
  const part = (p) => ({
    minStock: 5,
    isActive: true,
    images: [],
    warranty: { duration: p.warrantyMonths || 0, type: 'manufacturer' },
    ...p
  });
  spareParts.push(
    part({ name: 'Car Battery 12V 55Ah', partNumber: 'BAT-055', category: 'Electrical', brand: 'AGS', company: 'Suzuki', description: 'Maintenance-free 12V lead-acid battery for small and mid-size cars. Strong cold-cranking power for winter starts.', price: 18500, oldPrice: 19900, stock: 12, warrantyMonths: 12, specifications: [{ label: 'Voltage', value: '12 V' }, { label: 'Capacity', value: '55 Ah' }, { label: 'Cold cranking', value: '420 A' }, { label: 'Type', value: 'Maintenance-free' }], compatibility: [{ make: 'Suzuki', model: 'Cultus', year: '2017-2023' }, { make: 'Suzuki', model: 'Swift', year: '2018-2023' }, { make: 'Toyota', model: 'Yaris', year: '2020-2024' }], rating: { average: 4.7, count: 88 }, tags: ['battery', 'electrical', 'starting'], isFeatured: true }),
    part({ name: 'Radiator Coolant 4L', partNumber: 'CLT-004', category: 'Engine', brand: 'Prestone', company: 'Honda', description: 'Ready-to-use long-life coolant. Protects against overheating in summer and corrosion all year.', price: 3200, stock: 30, warrantyMonths: 0, specifications: [{ label: 'Volume', value: '4 litres' }, { label: 'Colour', value: 'Green' }, { label: 'Mix', value: 'Pre-diluted 50/50' }], compatibility: [{ make: 'Honda', model: 'City', year: '2015-2024' }, { make: 'Honda', model: 'Civic', year: '2016-2024' }, { make: 'Toyota', model: 'Corolla', year: '2014-2024' }], rating: { average: 4.6, count: 54 }, tags: ['coolant', 'overheating', 'radiator'] }),
    part({ name: 'Clutch Plate Kit', partNumber: 'CLK-210', category: 'Transmission', brand: 'Exedy', company: 'Suzuki', description: 'Clutch disc, pressure plate and release bearing. Smooth engagement for daily city driving.', price: 14800, oldPrice: 16500, stock: 6, warrantyMonths: 6, specifications: [{ label: 'Includes', value: 'Disc, pressure plate, bearing' }, { label: 'Disc diameter', value: '190 mm' }], compatibility: [{ make: 'Suzuki', model: 'Mehran', year: '2005-2019' }, { make: 'Suzuki', model: 'Bolan', year: '2005-2023' }], rating: { average: 4.4, count: 31 }, tags: ['clutch', 'transmission'] }),
    part({ name: 'Front Shock Absorber (Pair)', partNumber: 'SHK-118', category: 'Suspension', brand: 'KYB', company: 'Toyota', description: 'Gas-filled shocks for a firm, comfortable ride on broken roads.', price: 22500, stock: 8, warrantyMonths: 12, specifications: [{ label: 'Type', value: 'Gas-filled' }, { label: 'Position', value: 'Front, left and right' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2014-2020' }], rating: { average: 4.8, count: 47 }, tags: ['suspension', 'shocks'] }),
    part({ name: 'Wiper Blades (Pair)', partNumber: 'WPR-022', category: 'Exterior', brand: 'Bosch', company: 'Honda', description: 'Streak-free rubber blades for clear vision in monsoon rain.', price: 1800, stock: 40, warrantyMonths: 0, specifications: [{ label: 'Lengths', value: '24" + 16"' }, { label: 'Fitting', value: 'J-hook' }], compatibility: [{ make: 'Honda', model: 'City', year: '2009-2024' }, { make: 'Honda', model: 'Civic', year: '2012-2024' }], rating: { average: 4.5, count: 112 }, tags: ['wiper', 'rain'] }),
    part({ name: 'Cabin Air Filter', partNumber: 'CAF-031', category: 'Interior', brand: 'Denso', company: 'Kia', description: 'Keeps dust and pollen out of the cabin. Recommended every 10,000 km.', price: 1400, stock: 25, warrantyMonths: 0, specifications: [{ label: 'Media', value: 'Activated carbon' }], compatibility: [{ make: 'Kia', model: 'Sportage', year: '2019-2024' }, { make: 'Kia', model: 'Picanto', year: '2019-2024' }], rating: { average: 4.3, count: 19 }, tags: ['filter', 'ac', 'cabin'] }),
    part({ name: 'Tubeless Tyre 175/70 R13', partNumber: 'TYR-1713', category: 'Tyres', brand: 'General', company: 'Suzuki', description: 'All-season tubeless tyre with good grip in wet weather. Made in Pakistan.', price: 11200, stock: 20, warrantyMonths: 24, specifications: [{ label: 'Size', value: '175/70 R13' }, { label: 'Load index', value: '82' }, { label: 'Speed rating', value: 'T (190 km/h)' }], compatibility: [{ make: 'Suzuki', model: 'Cultus', year: '2007-2017' }, { make: 'Suzuki', model: 'Mehran', year: '2005-2019' }], rating: { average: 4.6, count: 73 }, tags: ['tyre', 'wheel'] }),
    part({ name: 'Brake Fluid DOT 4 (500 ml)', partNumber: 'BRF-004', category: 'Brakes', brand: 'Castrol', company: 'Hyundai', description: 'High boiling point brake fluid for consistent pedal feel.', price: 1100, stock: 35, warrantyMonths: 0, specifications: [{ label: 'Standard', value: 'DOT 4' }, { label: 'Volume', value: '500 ml' }], compatibility: [{ make: 'Hyundai', model: 'Tucson', year: '2020-2024' }, { make: 'Hyundai', model: 'Elantra', year: '2021-2024' }], rating: { average: 4.7, count: 29 }, tags: ['brakes', 'fluid'] })
  );
  
  
  // Added in December 2026. A live shop gets these once, sold out, until the
  // admin enters real stock (scripts/prepareHosted.js).
  spareParts.push(
    part({ name: 'Engine Oil 5W-30 (4L)', partNumber: 'OIL-530', category: 'Engine', brand: 'Shell', company: 'Toyota', description: 'Synthetic-blend engine oil for modern petrol engines. Enough for one oil change in most small and mid-size cars.', price: 7800, stock: 24, warrantyMonths: 0, specifications: [{ label: 'Grade', value: '5W-30' }, { label: 'Volume', value: '4 litres' }, { label: 'Engine type', value: 'Petrol' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2014-2024' }, { make: 'Honda', model: 'Civic', year: '2016-2024' }, { make: 'Toyota', model: 'Yaris', year: '2020-2024' }], tags: ['engine', 'oil', '5w30', 'service'], isFeatured: true }),
    part({ name: 'Fuel Filter', partNumber: 'FLT-012', category: 'Engine', brand: 'Denso', company: 'Suzuki', description: 'In-line fuel filter that keeps dirt out of the injectors. Replace it if the engine hesitates or is hard to start.', price: 1300, stock: 18, warrantyMonths: 6, specifications: [{ label: 'Type', value: 'In-line' }, { label: 'Body', value: 'Metal' }, { label: 'Change every', value: '40,000 km' }], compatibility: [{ make: 'Suzuki', model: 'Cultus', year: '2007-2017' }, { make: 'Suzuki', model: 'Mehran', year: '2012-2019' }], tags: ['fuel', 'filter', 'engine'] }),
    part({ name: 'Timing Belt Kit', partNumber: 'TMB-101', category: 'Engine', brand: 'Gates', company: 'Honda', description: 'Timing belt with tensioner and idler pulley. Changing all three together avoids doing the same job twice.', price: 9600, stock: 7, warrantyMonths: 12, specifications: [{ label: 'In the box', value: 'Belt, tensioner, idler' }, { label: 'Material', value: 'HNBR rubber' }, { label: 'Change every', value: '100,000 km' }], compatibility: [{ make: 'Honda', model: 'City', year: '2003-2008' }, { make: 'Honda', model: 'Civic', year: '1999-2005' }], tags: ['timing', 'belt', 'engine'] }),
    part({ name: 'Radiator', partNumber: 'RAD-330', category: 'Engine', brand: 'Denso', company: 'Toyota', description: 'Aluminium core radiator with plastic tanks. Built for long summer drives with the air conditioning on.', price: 21500, stock: 4, warrantyMonths: 12, specifications: [{ label: 'Core', value: 'Aluminium' }, { label: 'Gearbox', value: 'Manual' }, { label: 'Cap', value: 'Included' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2009-2014' }], tags: ['radiator', 'cooling', 'overheating'], isFeatured: true }),
    part({ name: 'Brake Disc Rotor (Front)', partNumber: 'BDR-240', category: 'Brakes', brand: 'Brembo', company: 'Honda', description: 'Ventilated front brake disc. Fix shaking when you brake by changing discs in pairs, with new pads.', price: 12500, stock: 6, warrantyMonths: 12, specifications: [{ label: 'Position', value: 'Front' }, { label: 'Type', value: 'Ventilated' }, { label: 'Sold as', value: 'One disc' }], compatibility: [{ make: 'Honda', model: 'Civic', year: '2016-2021' }, { make: 'Honda', model: 'BR-V', year: '2017-2022' }], tags: ['brake', 'disc', 'rotor'] }),
    part({ name: 'Brake Shoes (Rear)', partNumber: 'BSH-118', category: 'Brakes', brand: 'Nisshinbo', company: 'Suzuki', description: 'Set of rear drum brake shoes with even, quiet braking for city traffic.', price: 2900, stock: 14, warrantyMonths: 6, specifications: [{ label: 'Position', value: 'Rear' }, { label: 'Quantity', value: '4 pieces' }], compatibility: [{ make: 'Suzuki', model: 'Alto', year: '2019-2024' }, { make: 'Suzuki', model: 'Wagon R', year: '2014-2024' }, { make: 'Suzuki', model: 'Cultus', year: '2017-2024' }], tags: ['brake', 'shoes', 'drum'] }),
    part({ name: 'Car Horn (Pair)', partNumber: 'HRN-012', category: 'Electrical', brand: 'Hella', company: 'Toyota', description: 'High and low tone horn pair with brackets. Loud and clear on the motorway.', price: 3600, stock: 16, warrantyMonths: 6, specifications: [{ label: 'Voltage', value: '12 V' }, { label: 'Quantity', value: '2 horns' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2009-2024' }, { make: 'Suzuki', model: 'Swift', year: '2010-2024' }], tags: ['horn', 'electrical'] }),
    part({ name: 'Fog Lamp (Pair)', partNumber: 'FOG-220', category: 'Electrical', brand: 'Depo', company: 'Honda', description: 'Front fog lamps with a low, wide beam for foggy winter mornings.', price: 6400, stock: 9, warrantyMonths: 6, specifications: [{ label: 'Bulb', value: 'H11' }, { label: 'Quantity', value: '2 lamps' }], compatibility: [{ make: 'Honda', model: 'City', year: '2015-2020' }, { make: 'Honda', model: 'Civic', year: '2012-2015' }], tags: ['fog', 'lamp', 'light', 'smog'] }),
    part({ name: 'Alternator 12V 80A', partNumber: 'ALT-080', category: 'Electrical', brand: 'Denso', company: 'Toyota', description: 'Charges the battery while you drive. Check it if the battery light stays on or the battery keeps going flat.', price: 27500, stock: 3, minStock: 2, warrantyMonths: 6, specifications: [{ label: 'Voltage', value: '12 V' }, { label: 'Output', value: '80 A' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2009-2014' }, { make: 'Toyota', model: 'Vitz', year: '2006-2012' }], tags: ['alternator', 'charging', 'battery'] }),
    part({ name: 'Side Mirror (Left)', partNumber: 'MIR-115', category: 'Body', brand: 'Depo', company: 'Suzuki', description: 'Complete left side mirror with cover, ready to paint in your car’s colour.', price: 5200, stock: 8, warrantyMonths: 0, specifications: [{ label: 'Side', value: 'Left' }, { label: 'Adjustment', value: 'By hand' }, { label: 'Finish', value: 'Black, paintable' }], compatibility: [{ make: 'Suzuki', model: 'Cultus', year: '2017-2024' }], tags: ['mirror', 'body', 'side'] }),
    part({ name: 'Floor Mats (Set of 4)', partNumber: 'MAT-004', category: 'Interior', brand: 'Universal', company: 'Suzuki', description: 'Rubber floor mats that hold mud and water. Trim the edges to fit and rinse them clean.', price: 3400, stock: 22, warrantyMonths: 0, specifications: [{ label: 'Material', value: 'Rubber' }, { label: 'Quantity', value: '2 front, 2 rear' }], compatibility: [{ make: 'Suzuki', model: 'Alto', year: '2019-2024' }, { make: 'Toyota', model: 'Corolla', year: '2014-2024' }, { make: 'Honda', model: 'City', year: '2015-2024' }], tags: ['mats', 'interior', 'floor'] }),
    part({ name: 'Steering Wheel Cover', partNumber: 'SWC-038', category: 'Interior', brand: 'Universal', company: 'Toyota', description: 'Stitched cover with a firm grip that stays cooler in the sun.', price: 1500, stock: 26, warrantyMonths: 0, specifications: [{ label: 'Fits', value: '37-38 cm wheels' }, { label: 'Material', value: 'Synthetic leather' }], compatibility: [{ make: 'Toyota', model: 'Corolla', year: '2009-2024' }, { make: 'Honda', model: 'Civic', year: '2012-2024' }, { make: 'Suzuki', model: 'Swift', year: '2010-2024' }], tags: ['steering', 'cover', 'interior'] })
  );

  // Product illustrations live in the frontend at /images/parts/<slug>.svg.
  return spareParts.map((p) => ({
    ...p,
    images: [{ url: `/images/parts/${slugify(p.name)}.svg`, alt: p.name, isPrimary: true }],
  }));
};

const sampleMechanics = (() => {
const moreMechanics = [
    { name: 'Bilal Hussain', email: 'mechanic2@example.com', phone: '+923001234570', coords: [33.7215, 73.0433], address: 'F-7 Markaz, Islamabad', specialties: ['Electrical', 'AC', 'General'], rating: { average: 4.6, count: 41 }, minPrice: 800, vehicle: { make: 'Suzuki', model: 'Bolan', color: 'White', plateNumber: 'ISB-2231' } },
    { name: 'Hamza Tariq', email: 'mechanic3@example.com', phone: '+923001234571', coords: [33.6518, 73.0686], address: 'I-8 Markaz, Islamabad', specialties: ['Transmission', 'Suspension', 'Brakes'], rating: { average: 4.9, count: 63 }, minPrice: 1200, vehicle: { make: 'Honda', model: 'CG125', color: 'Black', plateNumber: 'ISB-7781' } },
    { name: 'Usman Raza', email: 'mechanic4@example.com', phone: '+923001234572', coords: [33.5984, 73.0441], address: 'Saddar, Rawalpindi', specialties: ['Engine', 'General', 'Electrical'], rating: { average: 4.5, count: 18 }, minPrice: 700, vehicle: { make: 'Suzuki', model: 'Ravi', color: 'Blue', plateNumber: 'RIR-4410' } },
  ];
  
  return moreMechanics;
})();

// Parts a shop filled before December 2026 doesn't have yet.
const CATALOG_2 = ['OIL-530', 'FLT-012', 'TMB-101', 'RAD-330', 'BDR-240', 'BSH-118', 'HRN-012', 'FOG-220', 'ALT-080', 'MIR-115', 'MAT-004', 'SWC-038'];

module.exports = { CATALOG_2, buildSpareParts, sampleMechanics };
