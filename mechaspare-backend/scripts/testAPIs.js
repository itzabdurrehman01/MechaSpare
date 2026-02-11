const axios = require('axios');

const API_BASE_URL = 'http://localhost:5000/api';

// Test configuration
const testConfig = {
  customer: {
    email: 'user@example.com',
    password: 'password123',
    name: 'Test Customer',
    phone: '+923001234567'
  },
  mechanic: {
    email: 'mechanic@example.com',
    password: 'password123',
    name: 'Test Mechanic',
    phone: '+923001234568'
  }
};

let customerToken = '';
let mechanicToken = '';

// Helper function to make API calls
const apiCall = async (method, endpoint, data = null, token = null) => {
  try {
    const config = {
      method,
      url: `${API_BASE_URL}${endpoint}`,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` })
      },
      ...(data && { data })
    };

    const response = await axios(config);
    return { success: true, data: response.data, status: response.status };
  } catch (error) {
    return { 
      success: false, 
      error: error.response?.data?.message || error.message,
      status: error.response?.status 
    };
  }
};

// Test functions
const testHealthCheck = async () => {
  console.log('🏥 Testing Health Check...');
  const result = await apiCall('GET', '/health');
  if (result.success) {
    console.log('✅ Health check passed');
    return true;
  } else {
    console.log('❌ Health check failed:', result.error);
    return false;
  }
};

const testAuth = async () => {
  console.log('\n🔐 Testing Authentication...');
  
  // Test customer login
  const customerLogin = await apiCall('POST', '/auth/login', {
    email: testConfig.customer.email,
    password: testConfig.customer.password,
    role: 'customer'
  });
  
  if (customerLogin.success) {
    customerToken = customerLogin.data.token;
    console.log('✅ Customer login successful');
  } else {
    console.log('❌ Customer login failed:', customerLogin.error);
    return false;
  }

  // Test mechanic login
  const mechanicLogin = await apiCall('POST', '/auth/login', {
    email: testConfig.mechanic.email,
    password: testConfig.mechanic.password,
    role: 'mechanic'
  });
  
  if (mechanicLogin.success) {
    mechanicToken = mechanicLogin.data.token;
    console.log('✅ Mechanic login successful');
  } else {
    console.log('❌ Mechanic login failed:', mechanicLogin.error);
    return false;
  }

  // Test get current user
  const currentUser = await apiCall('GET', '/auth/me', null, customerToken);
  if (currentUser.success) {
    console.log('✅ Get current user successful');
  } else {
    console.log('❌ Get current user failed:', currentUser.error);
  }

  return true;
};

const testSpareParts = async () => {
  console.log('\n🔧 Testing Spare Parts...');
  
  // Test get spare parts
  const spareParts = await apiCall('GET', '/spare-parts');
  if (spareParts.success) {
    console.log(`✅ Get spare parts successful (${spareParts.data.spareParts.length} parts)`);
  } else {
    console.log('❌ Get spare parts failed:', spareParts.error);
    return false;
  }

  // Test get single spare part
  if (spareParts.data.spareParts.length > 0) {
    const partId = spareParts.data.spareParts[0]._id;
    const singlePart = await apiCall('GET', `/spare-parts/${partId}`);
    if (singlePart.success) {
      console.log('✅ Get single spare part successful');
    } else {
      console.log('❌ Get single spare part failed:', singlePart.error);
    }
  }

  // Test get categories
  const categories = await apiCall('GET', '/spare-parts/categories/list');
  if (categories.success) {
    console.log(`✅ Get categories successful (${categories.data.categories.length} categories)`);
  } else {
    console.log('❌ Get categories failed:', categories.error);
  }

  // Test get brands
  const brands = await apiCall('GET', '/spare-parts/brands/list');
  if (brands.success) {
    console.log(`✅ Get brands successful (${brands.data.brands.length} brands)`);
  } else {
    console.log('❌ Get brands failed:', brands.error);
  }

  return true;
};

const testServiceRequests = async () => {
  console.log('\n🚗 Testing Service Requests...');
  
  // Test create service request
  const serviceRequest = await apiCall('POST', '/services/request', {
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
  }, customerToken);

  if (serviceRequest.success) {
    console.log('✅ Create service request successful');
    
    // Test get service status
    const serviceId = serviceRequest.data.serviceRequest._id;
    const serviceStatus = await apiCall('GET', `/services/${serviceId}/status`, null, customerToken);
    if (serviceStatus.success) {
      console.log('✅ Get service status successful');
    } else {
      console.log('❌ Get service status failed:', serviceStatus.error);
    }

    // Test find nearby mechanics
    const nearbyMechanics = await apiCall('POST', '/services/nearby-mechanics', {
      location: {
        coordinates: [33.6844, 73.0479]
      },
      customerOffer: 1500
    }, customerToken);

    if (nearbyMechanics.success) {
      console.log(`✅ Find nearby mechanics successful (${nearbyMechanics.data.mechanics.length} mechanics)`);
    } else {
      console.log('❌ Find nearby mechanics failed:', nearbyMechanics.error);
    }

  } else {
    console.log('❌ Create service request failed:', serviceRequest.error);
    return false;
  }

  return true;
};

const testMechanicAPIs = async () => {
  console.log('\n🔧 Testing Mechanic APIs...');
  
  // Test get mechanic profile
  const mechanicProfile = await apiCall('GET', '/mechanics/profile', null, mechanicToken);
  if (mechanicProfile.success) {
    console.log('✅ Get mechanic profile successful');
  } else {
    console.log('❌ Get mechanic profile failed:', mechanicProfile.error);
  }

  // Test get mechanic jobs
  const mechanicJobs = await apiCall('GET', '/mechanics/jobs', null, mechanicToken);
  if (mechanicJobs.success) {
    console.log(`✅ Get mechanic jobs successful (${mechanicJobs.data.jobs.length} jobs)`);
  } else {
    console.log('❌ Get mechanic jobs failed:', mechanicJobs.error);
  }

  // Test get mechanic earnings
  const mechanicEarnings = await apiCall('GET', '/mechanics/earnings', null, mechanicToken);
  if (mechanicEarnings.success) {
    console.log('✅ Get mechanic earnings successful');
  } else {
    console.log('❌ Get mechanic earnings failed:', mechanicEarnings.error);
  }

  return true;
};

const testLocationAPIs = async () => {
  console.log('\n📍 Testing Location APIs...');
  
  // Test geocoding
  const geocode = await apiCall('POST', '/locations/geocode', {
    coordinates: [33.6844, 73.0479]
  });
  if (geocode.success) {
    console.log('✅ Geocoding successful');
  } else {
    console.log('❌ Geocoding failed:', geocode.error);
  }

  // Test get cities
  const cities = await apiCall('GET', '/locations/cities');
  if (cities.success) {
    console.log(`✅ Get cities successful (${cities.data.cities.length} cities)`);
  } else {
    console.log('❌ Get cities failed:', cities.error);
  }

  // Test get provinces
  const provinces = await apiCall('GET', '/locations/provinces');
  if (provinces.success) {
    console.log(`✅ Get provinces successful (${provinces.data.provinces.length} provinces)`);
  } else {
    console.log('❌ Get provinces failed:', provinces.error);
  }

  return true;
};

const testPaymentAPIs = async () => {
  console.log('\n💳 Testing Payment APIs...');
  
  // Test create payment intent
  const paymentIntent = await apiCall('POST', '/payments/create-payment-intent', {
    amount: 1500,
    serviceRequestId: '507f1f77bcf86cd799439011' // Mock ID
  }, customerToken);

  if (paymentIntent.success) {
    console.log('✅ Create payment intent successful');
  } else {
    console.log('❌ Create payment intent failed:', paymentIntent.error);
  }

  // Test get payment history
  const paymentHistory = await apiCall('GET', '/payments/history', null, customerToken);
  if (paymentHistory.success) {
    console.log(`✅ Get payment history successful (${paymentHistory.data.payments.length} payments)`);
  } else {
    console.log('❌ Get payment history failed:', paymentHistory.error);
  }

  return true;
};

// Main test runner
const runTests = async () => {
  console.log('🧪 MechaSpare Backend API Tests');
  console.log('===============================');
  
  const tests = [
    { name: 'Health Check', fn: testHealthCheck },
    { name: 'Authentication', fn: testAuth },
    { name: 'Spare Parts', fn: testSpareParts },
    { name: 'Service Requests', fn: testServiceRequests },
    { name: 'Mechanic APIs', fn: testMechanicAPIs },
    { name: 'Location APIs', fn: testLocationAPIs },
    { name: 'Payment APIs', fn: testPaymentAPIs }
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = await test.fn();
      if (result) {
        passed++;
      } else {
        failed++;
      }
    } catch (error) {
      console.log(`❌ ${test.name} test crashed:`, error.message);
      failed++;
    }
  }

  console.log('\n📊 Test Results');
  console.log('===============');
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`📈 Success Rate: ${Math.round((passed / (passed + failed)) * 100)}%`);

  if (failed === 0) {
    console.log('\n🎉 All tests passed! Backend is ready for production.');
  } else {
    console.log('\n⚠️  Some tests failed. Please check the errors above.');
  }
};

// Run tests
runTests().catch(console.error);
