// Application constants
const ROLES = {
  CUSTOMER: 'customer',
  MECHANIC: 'mechanic',
  ADMIN: 'admin'
};

const SERVICE_TYPES = {
  EMERGENCY: 'emergency',
  MAINTENANCE: 'maintenance',
  REPAIR: 'repair',
  DIAGNOSTIC: 'diagnostic'
};

const SERVICE_STATUS = {
  PENDING: 'pending',
  ASSIGNED: 'assigned',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
};

const ORDER_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled'
};

const PAYMENT_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded'
};

const SPARE_PARTS_CATEGORIES = [
  'Engine',
  'Brakes',
  'Electrical',
  'Transmission',
  'Suspension',
  'Tyres',
  'Body',
  'Interior',
  'Exterior'
];

const MECHANIC_SPECIALTIES = [
  'Engine',
  'Brakes',
  'Electrical',
  'Transmission',
  'Suspension',
  'AC',
  'General',
  'Towing'
];

const VERIFICATION_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected'
};

const NOTIFICATION_TYPES = {
  SERVICE_REQUEST: 'service_request',
  SERVICE_UPDATE: 'service_update',
  ORDER_UPDATE: 'order_update',
  PAYMENT_UPDATE: 'payment_update',
  SYSTEM: 'system'
};

module.exports = {
  ROLES,
  SERVICE_TYPES,
  SERVICE_STATUS,
  ORDER_STATUS,
  PAYMENT_STATUS,
  SPARE_PARTS_CATEGORIES,
  MECHANIC_SPECIALTIES,
  VERIFICATION_STATUS,
  NOTIFICATION_TYPES
};
