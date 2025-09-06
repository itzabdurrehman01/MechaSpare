// src/pages/mechanic/MechanicPayoutsPage.js
import React from 'react';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
import { Banknote, Landmark } from 'lucide-react';
import './MechanicPayoutsPage.scss';

const mockTransactions = [
    { id: 1, type: 'Payout', date: 'Sep 01, 2025', amount: -15000, status: 'Completed' },
    { id: 2, type: 'Job #1024', date: 'Aug 31, 2025', amount: 2500, status: 'Credited' },
    { id: 3, type: 'Job #1023', date: 'Aug 30, 2025', amount: 1800, status: 'Credited' },
];

const MechanicPayoutsPage = () => {
    return (
        <div className="mechanic-payouts-page">
            <div className="payouts-grid">
                <div className="widget balance-widget">
                    <h4>Available Balance</h4>
                    <p className="balance-amount">PKR 8,100</p>
                    <Button variant="primary" size="large" fullWidth>
                        <Banknote /> Withdraw Funds
                    </Button>
                </div>
                <div className="widget bank-details-widget">
                    <h4><Landmark /> Bank Account</h4>
                    <form>
                        <InputField label="Bank Name" defaultValue="Meezan Bank" />
                        <InputField label="Account Holder Name" defaultValue="Zain Ahmed" />
                        <InputField label="Account Number" defaultValue="**** **** **** 1234" />
                        <Button>Update Account</Button>
                    </form>
                </div>
            </div>

            <div className="widget transaction-history-widget">
                <h3>Transaction History</h3>
                <div className="transaction-list">
                    {mockTransactions.map(t => (
                        <div key={t.id} className="transaction-item">
                            <div className="transaction-details">
                                <strong>{t.type}</strong>
                                <span>{t.date}</span>
                            </div>
                            <strong className={`transaction-amount ${t.amount > 0 ? 'credit' : 'debit'}`}>
                                {t.amount > 0 ? '+' : '-'} PKR {Math.abs(t.amount).toLocaleString()}
                            </strong>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default MechanicPayoutsPage;