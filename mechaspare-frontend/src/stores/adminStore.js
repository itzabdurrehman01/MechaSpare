// src/stores/adminStore.js
// What is waiting for the admin right now. Shared by the sidebar and the overview.
import { create } from 'zustand';
import api from '../services/apiService';
import { adminService } from '../services/adminService';
import { docsService } from '../services/docsService';
import { supportService } from '../services/supportService';

const total = (d) => d.pagination?.total ?? 0;

export const useAdminStore = create((set) => ({
  counts: null, // { mechanics, orders, returns, problems, support, payouts, errors, lowStock, backup }; a number is null if it couldn't be loaded
  refresh: async () => {
    const jobs = {
      mechanics: Promise.all([adminService.getMechanics({ status: 'pending', limit: 1 }).then(total), docsService.selfies().then((l) => l.length)]).then(([a, b]) => a + b),
      orders: Promise.all(['pending', 'processing'].map((status) => adminService.getOrders({ status, limit: 1 }).then(total))).then(([a, b]) => a + b),
      returns: api.get('/returns', { params: { status: 'open' } }).then((r) => r.data.returns.length),
      problems: Promise.all([api.get('/disputes', { params: { status: 'open' } }), api.get('/safety/alerts'), api.get('/job-rules/fake-reports'), api.get('/admin/cancellations')]).then(([d, a, f, c]) => d.data.disputes.length + a.data.alerts.length + f.data.reports.length + c.data.reviews.length),
      alerts: api.get('/safety/alerts').then((r) => r.data.alerts.length),
      support: supportService.all('open').then((t) => t.length),
      payouts: Promise.all([api.get('/payouts'), api.get('/wallet/topups')]).then(([p, w]) => p.data.waiting + w.data.waiting),
      errors: api.get('/errors').then((r) => r.data.open + (r.data.emails.waiting ? 1 : 0)),
      backup: api.get('/admin/backups').then((r) => (r.data.lastDownloadAt && Date.now() - new Date(r.data.lastDownloadAt).getTime() < 7 * 86400000 ? 0 : 1)),
      lowStock: adminService.getParts({ status: 'low-stock', limit: 1 }).then(total),
    };
    const keys = Object.keys(jobs);
    const results = await Promise.allSettled(Object.values(jobs));
    set({ counts: Object.fromEntries(keys.map((k, i) => [k, results[i].status === 'fulfilled' ? results[i].value : null])) });
  },
}));
