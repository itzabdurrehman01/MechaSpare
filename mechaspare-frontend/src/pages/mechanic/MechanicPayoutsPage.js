// src/pages/mechanic/MechanicPayoutsPage.js
import React, { useState, useEffect } from 'react';
import { supportService } from '../../services/supportService';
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

    // Files a billing ticket so the team can transfer the balance to the saved account.
    const handleWithdraw = async () => {
        if (!balance) { showToast('There’s nothing to pay out yet.', 'info'); return; }
        if (!bankDetails.accountNumber) { showToast('Add your bank account first.', 'error'); return; }
        try {
            const t = await supportService.send({
                category: 'billing',
                subject: `Payout request: PKR ${balance.toLocaleString()}`,
                message: `Please pay out PKR ${balance.toLocaleString()} to ${bankDetails.bankName}, account ${bankDetails.accountNumber} (${bankDetails.accountTitle}).`,
            });
            showToast(`Payout requested. Reference ${t.ticketNumber}.`, 'success');
        } catch (e) {
            showToast(e.message, 'error');
        }
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="mechanic-payouts-page">
            <div className="payouts-grid">
                <div className="widget balance-widget">
                    <h4>Waiting to be paid out</h4>
                    <p className="balance-amount">PKR {balance.toLocaleString()}</p>
                    <Button variant="primary" size="large" fullWidth onClick={handleWithdraw}>
                        <Banknote /> Request payout
                    </Button>
                </div>
                <div className="widget bank-details-widget">
                    <h4><Landmark /> Bank account for payouts</h4>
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
                        <Button disabled={updating}>{updating ? 'Saving…' : 'Save bank account'}</Button>
                    </form>
                </div>
            </div>

            <div className="widget transaction-history-widget">
                <h3>Payout history</h3>
                <div className="transaction-list">
                    {transactions.length === 0 ? <p className="no-data">No payouts yet.</p> : transactions.map(t => (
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