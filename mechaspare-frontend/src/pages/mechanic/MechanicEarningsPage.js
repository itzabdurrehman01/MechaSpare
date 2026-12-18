// src/pages/mechanic/MechanicEarningsPage.js

import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { DollarSign, ArrowUp, ArrowDown, CheckCircle } from 'lucide-react';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicEarningsPage.scss';

const MechanicEarningsPage = () => {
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
                    pendingPayout: earnings.earnings?.pending || 0,
                    totalEarned: earnings.earnings?.total || 0
                }));

                // Process Recent Transactions
                const jobs = jobsData.jobs || [];
                const transactions = jobs.map(job => ({
                    id: job._id,
                    customer: job.customer?.name || 'Unknown',
                    amount: job.pricing?.finalPrice || 0,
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

                const weeklyEarnings = weeklyJobs.reduce((sum, job) => sum + (job.pricing?.finalPrice || 0), 0);
                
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
                    chartDataObj[dayName] += (job.pricing?.finalPrice || 0);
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
        grid: token('--border-light', '#dedad2'),
        text: token('--text-tertiary', '#646c75'),
        ink: token('--text-primary', '#15191e'),
        surface: token('--bg-surface', '#fbfaf7'),
    };

    return (
        <div className="mechanic-earnings-page">
            <div className="dashboard-stats">
                <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign/></div>
                    <div><h4>This week</h4><p>PKR {stats.weeklyEarnings.toLocaleString()}</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper"><ArrowUp/></div>
                    <div><h4>Total earned</h4><p>PKR {(stats.totalEarned || 0).toLocaleString()}</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign/></div>
                    <div><h4>Waiting to be paid out</h4><p>PKR {stats.pendingPayout.toLocaleString()}</p></div>
                </div>
            </div>

            <div className="widget">
                <h3>This week, day by day</h3>
                <div className="chart-wrapper">
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={earningsData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                            <CartesianGrid stroke={chart.grid} vertical={false} />
                            <XAxis dataKey="name" tick={{ fill: chart.text, fontSize: 12 }} axisLine={{ stroke: chart.grid }} tickLine={false} />
                            <YAxis tick={{ fill: chart.text, fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              cursor={{ fill: chart.grid, opacity: 0.4 }}
                              contentStyle={{ background: chart.surface, border: `1px solid ${chart.grid}`, borderRadius: 8, color: chart.ink }}
                              formatter={(v) => [`PKR ${Number(v).toLocaleString()}`, 'Earned']}
                            />
                            <Bar dataKey="earnings" fill={chart.bar} name="Earned (PKR)" radius={[6, 6, 0, 0]} maxBarSize={44} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

             <div className="widget">
                <h3>Recent jobs paid</h3>
                <div className="transaction-list">
                    {recentTransactions.length === 0 ? (
                        <p className="no-data">No completed transactions yet.</p>
                    ) : (
                        recentTransactions.map(t => (
                            <div key={t.id} className="transaction-item">
                                <div className="icon-wrapper icon-wrapper--ok"><CheckCircle /></div>
                                <div className="transaction-details">
                                    <strong>Service for {t.customer}</strong>
                                    <span>{t.date}</span>
                                </div>
                                <strong className="transaction-amount">+ PKR {t.amount.toLocaleString()}</strong>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default MechanicEarningsPage;