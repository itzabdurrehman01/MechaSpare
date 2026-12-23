// services/payments/card.js
// Card payments through Stripe Checkout. Settings: STRIPE_SECRET_KEY (sk_test_... to test).

let stripe = null;
const client = () => {
  if (!stripe && process.env.STRIPE_SECRET_KEY) stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  return stripe;
};

const enabled = () => !!process.env.STRIPE_SECRET_KEY;

const start = async ({ payment, returnUrl, cancelUrl, description, customer }) => {
  const session = await client().checkout.sessions.create({
    mode: 'payment',
    customer_email: customer?.email,
    client_reference_id: payment.reference,
    line_items: [{
      quantity: 1,
      price_data: { currency: 'pkr', unit_amount: Math.round(payment.amount * 100), product_data: { name: description.slice(0, 120) } }
    }],
    success_url: `${returnUrl}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: cancelUrl,
    metadata: { payment: String(payment._id), reference: payment.reference }
  });
  return { type: 'redirect', url: session.url, providerRef: session.id };
};

// The return carries the session id; ask Stripe what actually happened.
const verifyReturn = async (query) => {
  const session = await client().checkout.sessions.retrieve(String(query.session_id || ''));
  const paid = session.payment_status === 'paid';
  return {
    ok: true,
    reference: session.client_reference_id,
    paid,
    amount: session.amount_total / 100,
    providerRef: session.payment_intent || session.id,
    reason: paid ? undefined : `Card payment ${session.payment_status}`
  };
};

const refund = async (payment, amount) => {
  const r = await client().refunds.create({ payment_intent: payment.providerRef, amount: Math.round(amount * 100) });
  return r.id;
};

module.exports = { id: 'card', label: 'Debit or credit card', enabled, start, verifyReturn, refund };
