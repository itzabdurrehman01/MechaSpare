// src/pages/mechanic/MechanicEarningsPage.js

import React from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { DollarSign, ArrowUp, ArrowDown, CheckCircle } from 'lucide-react';
import './MechanicEarningsPage.scss';

const earningsData = [
  { name: 'Mon', earnings: 3500 }, { name: 'Tue', earnings: 5200 }, { name: 'Wed', earnings: 4100 },
  { name: 'Thu', earnings: 6800 }, { name: 'Fri', earnings: 7200 }, { name: 'Sat', earnings: 9500 },
  { name: 'Sun', earnings: 8100 },
];

const recentTransactions = [
  { id: 'txn1', customer: 'Aisha K.', amount: 1500, date: 'Today, 2:30 PM', status: 'Completed' },
  { id: 'txn2', customer: 'Bilal Khan', amount: 2200, date: 'Yesterday, 6:00 PM', status: 'Completed' },
  { id: 'txn3', customer: 'Fatima Z.', amount: 1200, date: 'Sep 03, 2025', status: 'Completed' },
];

const MechanicEarningsPage = () => {
    return (
        <div className="mechanic-earnings-page">
            <div className="dashboard-stats">
                <div className="stat-card">
                    <div className="icon-wrapper green"><DollarSign/></div>
                    <div><h4>This Week's Earnings</h4><p>PKR 44,400</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper blue"><ArrowUp/></div>
                    <div><h4>Change vs Last Week</h4><p>+15.2%</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper orange"><DollarSign/></div>
                    <div><h4>Pending Payout</h4><p>PKR 8,100</p></div>
                </div>
            </div>

            <div className="widget">
                <h3>Weekly Performance</h3>
                <div className="chart-wrapper">
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={earningsData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="name" />
                            <YAxis />
                            <Tooltip cursor={{fill: 'rgba(37, 99, 235, 0.1)'}}/>
                            <Legend />
                            <Bar dataKey="earnings" fill="#2563eb" name="Earnings (PKR)" radius={[5, 5, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

             <div className="widget">
                <h3>Recent Transactions</h3>
                <div className="transaction-list">
                    {recentTransactions.map(t => (
                        <div key={t.id} className="transaction-item">
                            <div className="icon-wrapper green small"><CheckCircle /></div>
                            <div className="transaction-details">
                                <strong>Service for {t.customer}</strong>
                                <span>{t.date}</span>
                            </div>
                            <strong className="transaction-amount">+ PKR {t.amount.toLocaleString()}</strong>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default MechanicEarningsPage;