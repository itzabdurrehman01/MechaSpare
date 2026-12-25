// src/pages/mechanic/MechanicEarningsPage.js

import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { DollarSign, ArrowUp, CheckCircle, Download } from 'lucide-react';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import { useT } from '../../i18n';
import { saveFile } from '../../services/saveFile';
import './MechanicEarningsPage.scss';

// Last 12 months, newest first: [{ label, from, to }]
const MONTHS = Array.from({ length: 12 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    const from = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    const to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    return { label: d.toLocaleDateString('en-PK', { month: 'long', year: 'numeric' }), from, to };
});

// The price and any tip.
const earned = (job) => (job.pricing?.finalPrice || 0) + (job.payment?.tip || 0);

const Statement = () => {
    const t = useT();
    const [month, setMonth] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const download = async () => {
        setBusy(true);
        setError('');
        try {
            const m = MONTHS[month];
            await saveFile('/mechanics/statement', { from: m.from, to: m.to, format: 'csv' }, `mechaspare-statement-${m.from.slice(0, 7)}.csv`);
        } catch (e) {
            setError('Could not download the statement. Try again.');
        } finally {
            setBusy(false);
        }
    };
    return (
        <section className="earnings-statement">
            <div>
                <h3>{t('Monthly statement')}</h3>
                <p>{t('Every finished job with the price, MechaSpare’s fee and what you earned. Opens in Excel or Google Sheets.')}</p>
            </div>
            <div className="earnings-statement__row">
                <select aria-label={t('Month')} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                    {MONTHS.map((m, i) => <option key={m.from} value={i}>{t(m.label)}</option>)}
                </select>
                <button type="button" onClick={download} disabled={busy}><Download size={16} /> {busy ? t('Preparing…') : t('Download CSV')}</button>
            </div>
            {error && <p className="earnings-statement__err" role="alert">{t(error)}</p>}
        </section>
    );
};

const MechanicEarningsPage = () => {
    const t = useT();
    const [earningsData, setEarningsData] = useState([]);
    const [recentTransactions, setRecentTransactions] = useState([]);
    const [stats, setStats] = useState({
        weeklyEarnings: 0,
        pendingPayout: 0,
        change: 0
    });
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setIsLoading(true);
                const [earnings, jobsData] = await Promise.all([
                    mechanicService.getEarnings(),
                    mechanicService.getMechanicJobs('completed', 1)
                ]);

                // Process Pending Payout
                setStats(prev => ({
                    ...prev,
                    pendingPayout: earnings.payout?.available || 0,
                    totalEarned: earnings.earnings?.total || 0
                }));

                // Process Recent Transactions
                const jobs = jobsData.jobs || [];
                const transactions = jobs.map(job => ({
                    id: job._id,
                    customer: job.customer?.name || 'Unknown',
                    amount: earned(job),
                    tip: job.payment?.tip || 0,
                    date: new Date(job.completionTime || job.updatedAt).toLocaleDateString() + ' ' + new Date(job.completionTime || job.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    status: 'Completed'
                })).slice(0, 5);
                setRecentTransactions(transactions);

                // Process Weekly Earnings
                const now = new Date();
                const dayOfWeek = now.getDay(); // 0 (Sun) - 6 (Sat)
                const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek; // Adjust so Monday is start
                const startOfWeek = new Date(now);
                startOfWeek.setDate(now.getDate() + diffToMon);
                startOfWeek.setHours(0, 0, 0, 0);

                const weeklyJobs = jobs.filter(job => {
                    const jobDate = new Date(job.completionTime || job.updatedAt);
                    return jobDate >= startOfWeek;
                });

                const weeklyEarnings = weeklyJobs.reduce((sum, job) => sum + earned(job), 0);
                
                setStats(prev => ({
                    ...prev,
                    weeklyEarnings
                }));
                
                // Chart Data
                const daysMap = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };
                // Initialize with 0
                const chartDataObj = { 'Mon': 0, 'Tue': 0, 'Wed': 0, 'Thu': 0, 'Fri': 0, 'Sat': 0, 'Sun': 0 };
                
                weeklyJobs.forEach(job => {
                    const jobDate = new Date(job.completionTime || job.updatedAt);
                    const dayName = daysMap[jobDate.getDay()];
                    chartDataObj[dayName] += earned(job);
                });
                
                const chartData = [
                    { name: 'Mon', earnings: chartDataObj['Mon'] },
                    { name: 'Tue', earnings: chartDataObj['Tue'] },
                    { name: 'Wed', earnings: chartDataObj['Wed'] },
                    { name: 'Thu', earnings: chartDataObj['Thu'] },
                    { name: 'Fri', earnings: chartDataObj['Fri'] },
                    { name: 'Sat', earnings: chartDataObj['Sat'] },
                    { name: 'Sun', earnings: chartDataObj['Sun'] },
                ];
                
                setEarningsData(chartData);

            } catch (error) {
                console.error("Error fetching earnings data", error);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    if (isLoading) return <LoadingSpinner />;

    // Recharts needs real colours, so read the current theme's tokens.
    const css = getComputedStyle(document.documentElement);
    const token = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    const chart = {
        bar: token('--safety', '#f2b705'),
        grid: token('--border-light', '#dbe1e6'),
        text: token('--text-tertiary', '#646c75'),
        ink: token('--text-primary', '#15191e'),
        surface: token('--bg-surface', '#ffffff'),
    };

    return (
        <div className="mechanic-earnings-page">
            <Statement />
            <div className="dashboard-stats">
                <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign/></div>
                    <div><h4>{t('This week')}</h4><p>{t('PKR {x}', { x: stats.weeklyEarnings.toLocaleString() })}</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper"><ArrowUp/></div>
                    <div><h4>{t('Total earned')}</h4><p>{t('PKR {x}', { x: (stats.totalEarned || 0).toLocaleString() })}</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign/></div>
                    <div><h4>{t('Ready to be paid out')}</h4><p>{t('PKR {x}', { x: stats.pendingPayout.toLocaleString() })}</p></div>
                </div>
            </div>

            <div className="widget">
                <h3>{t('This week, day by day')}</h3>
                <div className="chart-wrapper">
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={earningsData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                            <CartesianGrid stroke={chart.grid} vertical={false} />
                            <XAxis dataKey="name" tickFormatter={t} tick={{ fill: chart.text, fontSize: 12 }} axisLine={{ stroke: chart.grid }} tickLine={false} />
                            <YAxis tick={{ fill: chart.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              labelFormatter={t}
                              cursor={{ fill: chart.grid, opacity: 0.4 }}
                              contentStyle={{ background: chart.surface, border: `1px solid ${chart.grid}`, borderRadius: 8, color: chart.ink }}
                              formatter={(v) => [`PKR ${Number(v).toLocaleString()}`, t('Earned')]}
                            />
                            <Bar dataKey="earnings" fill={chart.bar} name="Earned (PKR)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

             <div className="widget">
                <h3>{t('Recent jobs paid')}</h3>
                <div className="transaction-list">
                    {recentTransactions.length === 0 ? (
                        <p className="no-data">{t('No completed transactions yet.')}</p>
                    ) : (
                        recentTransactions.map(job => (
                            <div key={job.id} className="transaction-item">
                                <div className="icon-wrapper icon-wrapper--ok"><CheckCircle /></div>
                                <div className="transaction-details">
                                    <strong>{t('Service for {name}', { name: job.customer })}</strong>
                                    <span>{job.date}{job.tip ? `${t(',')} ${t('with a {price} tip', { price: `PKR ${job.tip.toLocaleString()}` })}` : ''}</span>
                                </div>
                                <strong className="transaction-amount">{t('+ PKR {x}', { x: job.amount.toLocaleString() })}</strong>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default MechanicEarningsPage;