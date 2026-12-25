// utils/csv.js
// Rows as a CSV file that Excel opens correctly.
const cell = (v) => {
  const str = String(v ?? '');
  // Text that starts like a formula is quoted so a spreadsheet doesn't run it.
  const safe = typeof v !== 'number' && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const sendCsv = (res, filename, rows) => {
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${filename}"`, 'Cache-Control': 'no-store' });
  // The first character tells Excel the file is UTF-8, so Urdu names show properly.
  return res.send(`\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`);
};

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD in Pakistan time; the last 30 days when left out. */
const readPeriod = ({ from: a, to: b }) => {
  const from = a ? new Date(`${a}T00:00:00+05:00`) : new Date(Date.now() - 30 * 86400_000);
  const to = b ? new Date(`${b}T23:59:59.999+05:00`) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) return { error: 'Pick a valid date range' };
  if (to - from > 367 * 86400_000) return { error: 'Pick at most one year' };
  return { from, to };
};

/** The date in Pakistan, as YYYY-MM-DD. */
const pkDate = (d) => (d ? new Date(new Date(d).getTime() + 5 * 3600_000).toISOString().slice(0, 10) : '');

module.exports = { sendCsv, readPeriod, pkDate };
