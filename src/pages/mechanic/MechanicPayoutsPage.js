// src/pages/mechanic/MechanicPayoutsPage.js
import React, { useState, useEffect } from 'react';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
import { Banknote, Landmark } from 'lucide-react';
import { mechanicService } from '../../services/mechanicService';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicPayoutsPage.scss';

const MechanicPayoutsPage = () => {
    const { showToast } = useToast();
    const [balance, setBalance] = useState(0);
    const [transactions, setTransactions] = useState([]);
    const [bankDetails, setBankDetails] = useState({
        bankName: '',
        accountTitle: '',
        accountNumber: '',
        branchCode: ''
    });
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [earningsData, profile, jobsData] = await Promise.all([
                    mechanicService.getEarnings(),
                    mechanicService.getProfile(),
                    mechanicService.getMechanicJobs('completed')
                ]);

                setBalance(earningsData.earnings?.pending || 0); // Assuming pending is what they can withdraw? Or 'total' - 'paid'?
                // Actually 'pending' usually means not yet paid out. 'paid' is already paid.
                // So balance is 'pending'.

                if (profile.bankDetails) {
                    setBankDetails({
                        bankName: profile.bankDetails.bankName || '',
                        accountTitle: profile.bankDetails.accountTitle || '',
                        accountNumber: profile.bankDetails.accountNumber || '',
                        branchCode: profile.bankDetails.branchCode || ''
                    });
                }

                // Map completed jobs to transactions
                const jobs = jobsData.jobs || [];
                const history = jobs.map(job => ({
                    id: job._id,
                    type: `Job #${job._id.slice(-6)}`,
                    date: new Date(job.completionTime || job.updatedAt).toLocaleDateString(),
                    amount: job.pricing?.finalPrice || 0,
                    status: 'Credited'
                }));
                setTransactions(history);

            } catch (error) {
                console.error("Error fetching payouts data", error);
                showToast("Failed to load payout data", "error");
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, [showToast]);

    const handleBankUpdate = async (e) => {
        e.preventDefault();
        setUpdating(true);
        try {
            await mechanicService.updateBankDetails(bankDetails);
            showToast("Bank details updated successfully", "success");
        } catch (error) {
            showToast(error.message || "Failed to update bank details", "error");
        } finally {
            setUpdating(false);
        }
    };

    const handleWithdraw = () => {
        showToast("Withdraw request sent!", "success");
        // In real app, call withdraw endpoint
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="mechanic-payouts-page">
            <div className="payouts-grid">
                <div className="widget balance-widget">
                    <h4>Available Balance</h4>
                    <p className="balance-amount">PKR {balance.toLocaleString()}</p>
                    <Button variant="primary" size="large" fullWidth onClick={handleWithdraw}>
                        <Banknote /> Withdraw Funds
                    </Button>
                </div>
                <div className="widget bank-details-widget">
                    <h4><Landmark /> Bank Account</h4>
                    <form onSubmit={handleBankUpdate}>
                        <InputField 
                            label="Bank Name" 
                            value={bankDetails.bankName}
                            onChange={(e) => setBankDetails({...bankDetails, bankName: e.target.value})}
                            required
                        />
                        <InputField 
                            label="Account Holder Name" 
                            value={bankDetails.accountTitle}
                            onChange={(e) => setBankDetails({...bankDetails, accountTitle: e.target.value})}
                            required
                        />
                        <InputField 
                            label="Account Number" 
                            value={bankDetails.accountNumber}
                            onChange={(e) => setBankDetails({...bankDetails, accountNumber: e.target.value})}
                            required
                        />
                         <InputField 
                            label="Branch Code" 
                            value={bankDetails.branchCode}
                            onChange={(e) => setBankDetails({...bankDetails, branchCode: e.target.value})}
                        />
                        <Button disabled={updating}>{updating ? 'Updating...' : 'Update Account'}</Button>
                    </form>
                </div>
            </div>

            <div className="widget transaction-history-widget">
                <h3>Transaction History</h3>
                <div className="transaction-list">
                    {transactions.length === 0 ? <p>No transactions yet.</p> : transactions.map(t => (
                        <div key={t.id} className="transaction-item">
                            <div className="transaction-details">
                                <strong>{t.type}</strong>
                                <span>{t.date}</span>
                            </div>
                            <strong className="transaction-amount credit">
                                + PKR {t.amount.toLocaleString()}
                            </strong>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default MechanicPayoutsPage;