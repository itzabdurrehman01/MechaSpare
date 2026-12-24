// Point the app at a throwaway database BEFORE server.js loads: server.js
// connects on import, and dotenv never overrides variables already set.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const SparePart = require('../models/SparePart');

describe('MechaSpare API Tests', () => {
  let customerToken;
  let mechanicToken;
  let adminToken;
  let customerId;
  let mechanicId;
  let serviceRequestId;
  let sparePartId;

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) {
      await new Promise((resolve, reject) => {
        mongoose.connection.once('connected', resolve);
        mongoose.connection.once('error', reject);
      });
    }
    // Never run (or clean up) against a real database.
    if (!/test/i.test(mongoose.connection.name)) {
      throw new Error(`Refusing to run tests against database "${mongoose.connection.name}"`);
    }
  });

  afterAll(async () => {
    if (!/test/i.test(mongoose.connection.name)) return;
    await User.deleteMany({});
    await Mechanic.deleteMany({});
    await ServiceRequest.deleteMany({});
    await SparePart.deleteMany({});
    await mongoose.connection.close();
  });

  describe('Authentication Tests', () => {
    test('POST /api/auth/register - Register customer', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test Customer',
          email: 'customer@test.com',
          password: 'password123',
          phone: '+923001234567',
          role: 'customer'
        });

      expect(response.status).toBe(201);
      expect(response.body.token).toBeDefined();
      expect(response.body.user.role).toBe('customer');
      
      customerToken = response.body.token;
      customerId = response.body.user.id;
    });

    test('POST /api/auth/register - Asking to be a mechanic still makes a customer', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test Mechanic',
          email: 'mechanic@test.com',
          password: 'password123',
          phone: '+923001234568',
          role: 'mechanic'
        });

      expect(response.status).toBe(201);
      expect(response.body.user.role).toBe('customer');
      expect(await Mechanic.countDocuments({ user: response.body.user.id })).toBe(0);

      mechanicToken = response.body.token;
      mechanicId = response.body.user.id;
      // Approved by the team (the application itself is tested in mechanicApplication.test.js).
      await User.updateOne({ _id: mechanicId }, { role: 'mechanic' });
      await Mechanic.create({ user: mechanicId, licenseNumber: 'LIC123456', specialties: ['Engine', 'Brakes'], experience: 5, hourlyRate: 2000, minPrice: 1000, verificationStatus: 'approved' });
    });

    test('POST /api/auth/login - Login customer', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'customer@test.com',
          password: 'password123',
          role: 'customer'
        });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
    });

    test('POST /api/auth/login - Login mechanic', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'mechanic@test.com',
          password: 'password123',
          role: 'mechanic'
        });

      expect(response.status).toBe(200);
      expect(response.body.token).toBeDefined();
    });

    test('GET /api/auth/me - Get current user', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.user.email).toBe('customer@test.com');
    });
  });

  describe('User Management Tests', () => {
    test('GET /api/users/profile - Get user profile', async () => {
      const response = await request(app)
        .get('/api/users/profile')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.user.name).toBe('Test Customer');
    });

    test('PUT /api/users/profile - Update user profile', async () => {
      const response = await request(app)
        .put('/api/users/profile')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          name: 'Updated Customer Name',
          phone: '+923001234569'
        });

      expect(response.status).toBe(200);
      expect(response.body.user.name).toBe('Updated Customer Name');
    });

    test('PUT /api/users/location - Update user location', async () => {
      const response = await request(app)
        .put('/api/users/location')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          coordinates: [33.6844, 73.0479],
          address: 'Test Address',
          city: 'Islamabad',
          province: 'Federal'
        });

      expect(response.status).toBe(200);
      expect(response.body.location.coordinates).toEqual([33.6844, 73.0479]);
    });
  });

  describe('Mechanic Tests', () => {
    test('GET /api/mechanics/profile - Get mechanic profile', async () => {
      const response = await request(app)
        .get('/api/mechanics/profile')
        .set('Authorization', `Bearer ${mechanicToken}`);

      expect(response.status).toBe(200);
      expect(response.body.mechanic.specialties).toContain('Engine');
    });

    test('PUT /api/mechanics/profile - Update mechanic profile', async () => {
      const response = await request(app)
        .put('/api/mechanics/profile')
        .set('Authorization', `Bearer ${mechanicToken}`)
        .send({
          specialties: ['Engine', 'Brakes', 'Electrical'],
          experience: 6,
          hourlyRate: 2500
        });

      expect(response.status).toBe(200);
      expect(response.body.mechanic.experience).toBe(6);
    });

    test('PUT /api/mechanics/availability - Update availability', async () => {
      const response = await request(app)
        .put('/api/mechanics/availability')
        .set('Authorization', `Bearer ${mechanicToken}`)
        .send({
          isAvailable: true,
          workingHours: {
            start: '09:00',
            end: '18:00'
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.availability.isAvailable).toBe(true);
    });
  });

  describe('Service Request Tests', () => {
    test('POST /api/services/request - Create service request', async () => {
      const response = await request(app)
        .post('/api/services/request')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          serviceType: 'emergency',
          vehicle: {
            make: 'Toyota',
            model: 'Corolla',
            year: 2020,
            color: 'White',
            plateNumber: 'ISB-1234'
          },
          issue: 'Engine not starting',
          details: 'Car won\'t start in the morning',
          location: {
            coordinates: [33.6844, 73.0479],
            address: 'Blue Area, Islamabad',
            city: 'Islamabad',
            province: 'Federal'
          },
          pricing: {
            customerOffer: 1500
          }
        });

      expect(response.status).toBe(201);
      expect(response.body.serviceRequest.status).toBe('pending');
      
      serviceRequestId = response.body.serviceRequest._id;
    });

    test('GET /api/services/nearby-mechanics - Find nearby mechanics', async () => {
      const response = await request(app)
        .post('/api/services/nearby-mechanics')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          location: {
            coordinates: [33.6844, 73.0479]
          },
          customerOffer: 1500
        });

      expect(response.status).toBe(200);
      expect(response.body.mechanics).toBeDefined();
    });

    test('GET /api/services/:id/status - Get service status', async () => {
      const response = await request(app)
        .get(`/api/services/${serviceRequestId}/status`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.serviceRequest._id).toBe(serviceRequestId);
    });
  });

  describe('Spare Parts Tests', () => {
    test('POST /api/spare-parts - Create spare part (Admin)', async () => {
      // First create an admin user
      const adminUser = new User({
        name: 'Admin User',
        email: 'admin@test.com',
        password: 'password123',
        phone: '+923001234570',
        role: 'admin'
      });
      await adminUser.save();

      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'admin@test.com',
          password: 'password123',
          role: 'admin'
        });

      adminToken = loginResponse.body.token;

      const response = await request(app)
        .post('/api/spare-parts')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Test Spare Part',
          partNumber: 'TSP-001',
          category: 'Engine',
          brand: 'Test Brand',
          company: 'Test Company',
          description: 'Test spare part description',
          price: 1000,
          stock: 10
        });

      expect(response.status).toBe(201);
      expect(response.body.sparePart.name).toBe('Test Spare Part');
      
      sparePartId = response.body.sparePart._id;
    });

    test('GET /api/spare-parts - Get all spare parts', async () => {
      const response = await request(app)
        .get('/api/spare-parts');

      expect(response.status).toBe(200);
      expect(response.body.spareParts).toBeDefined();
      expect(response.body.pagination).toBeDefined();
    });

    test('GET /api/spare-parts/:id - Get single spare part', async () => {
      const response = await request(app)
        .get(`/api/spare-parts/${sparePartId}`);

      expect(response.status).toBe(200);
      expect(response.body.sparePart._id).toBe(sparePartId);
    });

    test('POST /api/spare-parts/:id/reviews - Add review', async () => {
      const response = await request(app)
        .post(`/api/spare-parts/${sparePartId}/reviews`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          rating: 5,
          comment: 'Great product!'
        });

      expect(response.status).toBe(201);
      expect(response.body.review.rating).toBe(5);
    });
  });

  describe('Payment Tests', () => {
    test('POST /api/payments/create-payment-intent - Rejected until work has started', async () => {
      const response = await request(app)
        .post('/api/payments/create-payment-intent')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          amount: 1500,
          serviceRequestId: serviceRequestId
        });

      // The request is still pending here, so there is nothing to pay for yet.
      expect(response.status).toBe(404);
    });

    test('GET /api/payments/history - Get payment history', async () => {
      const response = await request(app)
        .get('/api/payments/history')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.payments).toBeDefined();
    });
  });

  describe('Location Tests', () => {
    test('POST /api/locations/geocode - Reverse geocoding', async () => {
      const response = await request(app)
        .post('/api/locations/geocode')
        .send({
          coordinates: [33.6844, 73.0479]
        });

      expect(response.status).toBe(200);
      expect(response.body.coordinates).toEqual({ lat: 33.6844, lng: 73.0479 });
    });

    test('GET /api/locations/cities - Get cities', async () => {
      const response = await request(app)
        .get('/api/locations/cities');

      expect(response.status).toBe(200);
      expect(response.body.cities).toBeDefined();
      expect(response.body.cities.length).toBeGreaterThan(0);
    });

    test('GET /api/locations/provinces - Get provinces', async () => {
      const response = await request(app)
        .get('/api/locations/provinces');

      expect(response.status).toBe(200);
      expect(response.body.provinces).toBeDefined();
      expect(response.body.provinces.length).toBeGreaterThan(0);
    });
  });

  describe('Admin Tests', () => {
    test('GET /api/admin/dashboard/stats - Get dashboard stats', async () => {
      const response = await request(app)
        .get('/api/admin/dashboard/stats')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.overview).toBeDefined();
      expect(response.body.revenue).toBeDefined();
    });

    test('GET /api/admin/users - Get all users', async () => {
      const response = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.users).toBeDefined();
      expect(response.body.pagination).toBeDefined();
    });

    test('GET /api/admin/mechanics - Get all mechanics', async () => {
      const response = await request(app)
        .get('/api/admin/mechanics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.mechanics).toBeDefined();
    });

    test('PUT /api/admin/mechanics/:id/verify - Verify mechanic', async () => {
      // The route takes the Mechanic profile id, not the user id.
      const profile = await Mechanic.findOne({ user: mechanicId });
      const response = await request(app)
        .put(`/api/admin/mechanics/${profile._id}/verify`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          status: 'approved'
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('approved');
    });
  });

  describe('Error Handling Tests', () => {
    test('POST /api/auth/login - Invalid credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'invalid@test.com',
          password: 'wrongpassword',
          role: 'customer'
        });

      expect(response.status).toBe(401);
      expect(response.body.message).toContain('Invalid email or password');
    });

    test('GET /api/users/profile - Unauthorized access', async () => {
      const response = await request(app)
        .get('/api/users/profile');

      expect(response.status).toBe(401);
      expect(response.body.message).toContain('Access denied');
    });

    test('GET /api/spare-parts/invalid-id - Invalid spare part ID', async () => {
      const response = await request(app)
        .get('/api/spare-parts/invalid-id');

      // Non-ObjectId paths don't match the :id route, so they're a clean 404.
      expect(response.status).toBe(404);
    });
  });

  describe('Validation Tests', () => {
    test('POST /api/auth/register - Missing required fields', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          name: 'Test User'
          // Missing email, password, phone, role
        });

      expect(response.status).toBe(400);
      expect(response.body.errors).toBeDefined();
    });

    test('POST /api/services/request - Invalid service type', async () => {
      const response = await request(app)
        .post('/api/services/request')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          serviceType: 'invalid-type',
          vehicle: {
            make: 'Toyota',
            model: 'Corolla',
            year: 2020
          },
          issue: 'Test issue',
          location: {
            coordinates: [33.6844, 73.0479]
          },
          pricing: {
            customerOffer: 1500
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.errors).toBeDefined();
    });
  });
});

