// src/components/ServiceCompletion/PaymentModal.js
import React from 'react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import './PaymentModal.scss';
import { CreditCard, ShieldCheck } from 'lucide-react';

const PaymentModal = ({ isOpen, onClose, serviceCost }) => {
    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Complete Your Payment">
            <div className="payment-modal">
                <div className="cost-summary">
                    <p>Total Amount Due</p>
                    <h3>PKR {serviceCost || '2500'}.00</h3>
                </div>

                <div className="payment-form">
                    <p className="form-label">Pay with Credit/Debit Card</p>
                    <div className="card-input-placeholder">
                        <CreditCard />
                        <span>Card Number</span>
                        <span>MM/YY CVC</span>
                    </div>
                </div>

                <div className="service-guarantee">
                    <ShieldCheck size={20} />
                    <span>All payments are secure and all services are guaranteed by MechaLink.</span>
                </div>

                <Button fullWidth size="large" onClick={onClose}>Pay Now</Button>
            </div>
        </Modal>
    );
};

export default PaymentModal;