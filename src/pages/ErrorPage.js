// src/pages/ErrorPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/UI/Button';
import { AlertTriangle } from 'lucide-react';

const ErrorPage = ({ message }) => {
    return (
        <div style={{ textAlign: 'center', padding: '4rem' }}>
            <AlertTriangle size={80} style={{ color: '#e2e8f0', marginBottom: '2rem' }} />
            <h2>Oops! Something Went Wrong</h2>
            <p style={{ color: '#475569', marginBottom: '2rem' }}>
                {message || "We encountered an unexpected error. Please try again later."}
            </p>
            <Link to="/"><Button>Go Back to Home</Button></Link>
        </div>
    );
};

export default ErrorPage;