// utils/receipt.js
// A one-page PDF receipt for a mechanic job or a parts order.
const PDFDocument = require('pdfkit');

const { approvedExtras, extrasTotal } = require('./jobRules');

const INK = '#15191e';
const SOFT = '#59626c';
const LINE = '#dbe1e6';
const YELLOW = '#f2b705';
const LEFT = 48;
const RIGHT = 547;

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const when = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' });
// The PDF's built-in font only has Latin letters. Anything else (a name in Urdu) is left out rather than printed as garbage.
const latin = (s) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e\xa0-\xff]/g, '').replace(/\s+/g, ' ').trim();
const ref = (id) => String(id).slice(-6).toUpperCase();

/** What goes on a job's receipt. `job` has customer and mechanic.user populated. */
const jobReceipt = (job) => {
  const price = job.payment?.amount ?? job.pricing?.finalPrice ?? job.pricing?.customerOffer ?? 0;
  const tip = job.payment?.tip || 0;
  const paid = ['paid', 'refunded'].includes(job.payment?.status);
  const method = job.payment?.method === 'cash' ? 'cash' : 'online or transfer';
  return {
    title: paid ? 'Receipt' : 'Bill',
    number: `Job ${ref(job._id)}`,
    date: job.payment?.paidAt || job.completionTime || job.updatedAt,
    facts: [
      ['Customer', job.customer?.name],
      ['Mechanic', job.mechanic?.user?.name],
      ['Car', [job.vehicle?.make, job.vehicle?.model, job.vehicle?.year].filter(Boolean).join(' ')],
      ['Place', job.location?.address]
    ],
    lines: [[job.visitOnly ? `Visit: ${job.issue}` : job.issue, '', price - extrasTotal(job)], ...approvedExtras(job).map((e) => [e.label, '', e.amount])],
    sums: tip ? [['Tip for the mechanic', tip]] : [],
    total: price + tip,
    status: job.guaranteeOf && !price ? 'Free under the repair guarantee.' : paid ? `Paid by ${method} on ${when(job.payment.paidAt || job.updatedAt)}.` : 'Not paid yet.',
    refund: job.payment?.refundAmount ? `Refunded ${pkr(job.payment.refundAmount)} on ${when(job.payment.refundedAt)}.` : ''
  };
};

const METHODS = { cod: 'cash on delivery', transfer: 'transfer', jazzcash: 'JazzCash', easypaisa: 'Easypaisa', card: 'card', sandbox: 'test payment' };
const orderReceipt = (order) => {
  const a = order.shippingAddress || {};
  const paid = ['paid', 'refunded'].includes(order.paymentStatus);
  return {
    title: paid ? 'Receipt' : 'Order summary',
    number: `Order ${ref(order._id)}`,
    date: order.createdAt,
    facts: [
      ['Customer', a.fullName],
      ['Deliver to', [a.addressLine1, a.addressLine2, a.city].filter(Boolean).join(', ')]
    ],
    lines: order.items.map((i) => [i.name, `${i.quantity} x ${pkr(i.price)}`, i.price * i.quantity]),
    sums: [
      ['Delivery', order.shippingFee],
      ...(order.promoDiscount ? [[`Code ${order.promoCode || ''}`, -order.promoDiscount]] : []),
      ...(order.creditUsed ? [['MechaSpare credit', -order.creditUsed]] : [])
    ],
    total: order.total,
    status: paid ? `Paid by ${METHODS[order.paymentMethod] || order.paymentMethod}.` : 'Not paid yet.',
    refund: order.refundedAmount ? `Refunded ${pkr(order.refundedAmount)}.` : order.paymentStatus === 'refunded' ? 'This payment was refunded.' : ''
  };
};

/** Write the receipt to a stream (the response). */
const writeReceipt = (r, out, contact = {}) => {
  const doc = new PDFDocument({ size: 'A4', margin: LEFT, info: { Title: `MechaSpare ${r.title.toLowerCase()}, ${r.number}`, Author: 'MechaSpare' } });
  doc.pipe(out);

  doc.rect(0, 0, 595, 92).fill('#1c2127');
  doc.rect(0, 92, 595, 5).fill(YELLOW);
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#ffffff').text('Mecha', LEFT, 34, { continued: true }).fillColor(YELLOW).text('Spare');
  doc.font('Helvetica-Bold').fontSize(18).fillColor('#ffffff').text(r.title, 300, 28, { width: RIGHT - 300, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor('#d5dbe0').text(`${r.number}, ${when(r.date)}`, 300, 52, { width: RIGHT - 300, align: 'right' });

  let y = 124;
  r.facts.forEach(([label, value]) => {
    const text = latin(value);
    if (!text) return;
    doc.font('Helvetica').fontSize(10).fillColor(SOFT).text(label, LEFT, y, { width: 90 });
    doc.fillColor(INK).text(text, 140, y, { width: RIGHT - 140 });
    y = Math.max(doc.y, y + 12) + 7;
  });

  const rule = () => { doc.moveTo(LEFT, y).lineTo(RIGHT, y).lineWidth(1).strokeColor(LINE).stroke(); y += 12; };
  const row = (left, middle, amount, bold) => {
    if (y > 740) { doc.addPage(); y = LEFT; }
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 13 : 10.5).fillColor(INK);
    doc.text(amount < 0 ? `- ${pkr(-amount)}` : pkr(amount), 430, y, { width: RIGHT - 430, align: 'right' });
    if (middle) doc.fillColor(SOFT).text(middle, 310, y, { width: 115, align: 'right' }).fillColor(INK);
    doc.text(latin(left) || 'Item', LEFT, y, { width: middle ? 255 : 370 });
    y = Math.max(doc.y, y + 14) + 9;
  };
  y += 10; rule();
  r.lines.forEach(([l, m, a]) => row(l, m, a));
  if (r.sums.length) { rule(); r.sums.forEach(([l, a]) => row(l, '', a)); }
  rule();
  row('Total', '', r.total, true);

  doc.font('Helvetica').fontSize(10.5).fillColor(INK).text([r.status, r.refund].filter(Boolean).join(' '), LEFT, y + 4, { width: RIGHT - LEFT });
  const help = [contact.phone, contact.email].map(latin).filter(Boolean).join(' or ');
  doc.fontSize(9.5).fillColor(SOFT).text(`Thank you for using MechaSpare.${help ? ` Questions? Contact us on ${help}.` : ' Questions? Send us a message from the Help page.'}`, LEFT, doc.y + 14, { width: RIGHT - LEFT });
  doc.end();
  return doc;
};

module.exports = { jobReceipt, orderReceipt, writeReceipt };
