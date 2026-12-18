const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const SparePart = require('../models/SparePart');
const ServiceRequest = require('../models/ServiceRequest');
const Order = require('../models/Order');
const Cart = require('../models/Cart');

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/mechaspare', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const seedDatabase = async () => {
  try {
    console.log('Starting database seeding...');

    // Clear existing data
    await User.deleteMany({});
    await Mechanic.deleteMany({});
    await SparePart.deleteMany({});
    // Jobs, orders and carts point at the users above, so clear them too.
    await ServiceRequest.deleteMany({});
    await Order.deleteMany({});
    await Cart.deleteMany({});

    // Create sample users
    const customer = new User({
      name: 'Muhammad Abdur Rehman',
      email: 'user@example.com',
      password: 'password123',
      phone: '+923001234567',
      role: 'customer',
      location: {
        type: 'Point',
        coordinates: [33.6844, 73.0479], // Islamabad
        address: 'Blue Area, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    const mechanicUser = new User({
      name: 'Zain Ahmed',
      email: 'mechanic@example.com',
      password: 'password123',
      phone: '+923001234568',
      role: 'mechanic',
      location: {
        type: 'Point',
        coordinates: [33.6944, 73.0519], // Near Islamabad
        address: 'F-8, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    const adminUser = new User({
      name: 'MechaSpare Admin',
      email: 'admin@example.com',
      password: 'password123',
      phone: '+923001234569',
      role: 'admin',
      location: {
        type: 'Point',
        coordinates: [33.6844, 73.0479], // Islamabad
        address: 'Blue Area, Islamabad',
        city: 'Islamabad',
        province: 'Federal'
      },
      isVerified: true
    });

    await customer.save();
    await mechanicUser.save();
    await adminUser.save();

    // Create mechanic profile
    const mechanic = new Mechanic({
      user: mechanicUser._id,
      licenseNumber: 'LIC123456',
      specialties: ['Engine', 'Brakes', 'Electrical'],
      experience: 5,
      hourlyRate: 2000,
      minPrice: 1000,
      maxDistance: 50,
      availability: {
        isAvailable: true,
        workingHours: {
          start: '08:00',
          end: '20:00'
        },
        workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
      },
      rating: {
        average: 4.8,
        count: 25
      },
      vehicle: {
        make: 'Honda',
        model: 'CD70',
        year: 2020,
        color: 'Red',
        plateNumber: 'ISB-1234'
      },
      isVerified: true,
      verificationStatus: 'approved',
      totalJobs: 50,
      completedJobs: 48,
      earnings: {
        total: 100000,
        pending: 5000,
        paid: 95000
      }
    });

    await mechanic.save();

    // A few more approved mechanics around Islamabad / Rawalpindi so a
    // customer can receive competing offers.
    const moreMechanics = [
      { name: 'Bilal Hussain', email: 'mechanic2@example.com', phone: '+923001234570', coords: [33.7215, 73.0433], address: 'F-7 Markaz, Islamabad', specialties: ['Electrical', 'AC', 'General'], rating: { average: 4.6, count: 41 }, minPrice: 800, vehicle: { make: 'Suzuki', model: 'Bolan', color: 'White', plateNumber: 'ISB-2231' } },
      { name: 'Hamza Tariq', email: 'mechanic3@example.com', phone: '+923001234571', coords: [33.6518, 73.0686], address: 'I-8 Markaz, Islamabad', specialties: ['Transmission', 'Suspension', 'Brakes'], rating: { average: 4.9, count: 63 }, minPrice: 1200, vehicle: { make: 'Honda', model: 'CG125', color: 'Black', plateNumber: 'ISB-7781' } },
      { name: 'Usman Raza', email: 'mechanic4@example.com', phone: '+923001234572', coords: [33.5984, 73.0441], address: 'Saddar, Rawalpindi', specialties: ['Engine', 'General', 'Electrical'], rating: { average: 4.5, count: 18 }, minPrice: 700, vehicle: { make: 'Suzuki', model: 'Ravi', color: 'Blue', plateNumber: 'RIR-4410' } },
    ];
    for (const m of moreMechanics) {
      const u = await new User({
        name: m.name,
        email: m.email,
        password: 'password123',
        phone: m.phone,
        role: 'mechanic',
        location: { type: 'Point', coordinates: m.coords, address: m.address, city: m.address.split(', ').pop(), province: m.address.includes('Rawalpindi') ? 'Punjab' : 'Federal' },
        isVerified: true
      }).save();
      await new Mechanic({
        user: u._id,
        licenseNumber: `LIC${m.phone.slice(-6)}`,
        specialties: m.specialties,
        experience: 3 + Math.round(m.rating.count / 10),
        hourlyRate: 1800,
        minPrice: m.minPrice,
        maxDistance: 30,
        availability: { isAvailable: true, workingHours: { start: '08:00', end: '22:00' }, workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
        rating: m.rating,
        vehicle: { ...m.vehicle, year: 2019 },
        isVerified: true,
        verificationStatus: 'approved',
        totalJobs: m.rating.count + 4,
        completedJobs: m.rating.count + 2,
        earnings: { total: m.rating.count * 1600, pending: 0, paid: m.rating.count * 1600 }
      }).save();
    }

    // Create sample spare parts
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

    await SparePart.insertMany(spareParts);

    console.log('Database seeded successfully!');
    console.log('Created:');
    console.log('- 6 users (1 customer, 4 mechanics, 1 admin)');
    console.log('- 4 approved mechanic profiles');
    console.log(`- ${spareParts.length} spare parts`);
    console.log('\nTest credentials:');
    console.log('Customer: user@example.com / password123');
    console.log('Mechanic: mechanic@example.com / password123 (also mechanic2..4@example.com)');
    console.log('Admin:    admin@example.com / password123');

  } catch (error) {
    console.error('Error seeding database:', error);
  } finally {
    mongoose.connection.close();
  }
};

seedDatabase();
