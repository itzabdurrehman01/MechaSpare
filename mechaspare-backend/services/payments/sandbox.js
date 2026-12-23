// services/payments/sandbox.js
// A pretend payment page for development and demos. Never available in
// production unless PAYMENTS_SANDBOX=true is set on purpose.

const enabled = () => (process.env.PAYMENTS_SANDBOX
  ? process.env.PAYMENTS_SANDBOX === 'true'
  : process.env.NODE_ENV !== 'production');

const start = ({ payment, frontendUrl }) => ({
  type: 'redirect',
  url: `${frontendUrl}/payment/test/${payment._id}`
});

module.exports = { id: 'sandbox', label: 'Test payment (no real money)', enabled, start };
