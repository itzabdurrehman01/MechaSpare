// src/pages/ErrorPage.js
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/UI/Button';
import { AlertTriangle, RefreshCw, Home, ChevronDown, ChevronUp } from 'lucide-react';
import { useT } from '../i18n';

const ErrorPage = ({ message, error, errorInfo, onReset }) => {
  const t = useT();
    const [showDetails, setShowDetails] = useState(false);
    const navigate = useNavigate();

    const handleGoHome = () => {
        navigate('/');
    };

    const handleReload = () => {
        if (onReset) {
            onReset();
        } else {
            window.location.reload();
        }
    };

    return (
        <div style={{ 
            textAlign: 'center', 
            padding: '4rem 2rem',
            minHeight: '60vh',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center'
        }}>
            <AlertTriangle size={80} style={{ color: '#ef4444', marginBottom: '2rem' }} />
            <h2 style={{ marginBottom: '1rem', color: '#1e293b' }}>{t('Oops! Something Went Wrong')}</h2>
            <p style={{ color: '#475569', marginBottom: '2rem', maxWidth: '600px' }}>
                {message || t('We encountered an unexpected error. Please try again later.')}
            </p>
            
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '2rem' }}>
                <Button onClick={handleReload} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <RefreshCw size={18} />
                    {t('Try Again')}
                </Button>
                <Button onClick={handleGoHome} variant="outline" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Home size={18} />
                    {t('Go Home')}
                </Button>
            </div>

            {process.env.NODE_ENV === 'development' && (error || errorInfo) && (
                <div style={{ 
                    marginTop: '2rem', 
                    width: '100%', 
                    maxWidth: '800px',
                    textAlign: 'left'
                }}>
                    <button
                        onClick={() => setShowDetails(!showDetails)}
                        style={{
                            background: 'transparent',
                            border: '1px solid #cbd5e1',
                            borderRadius: '8px',
                            padding: '0.75rem 1rem',
                            cursor: 'pointer',
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            color: '#64748b',
                            fontSize: '0.875rem'
                        }}
                    >
                        <span>{t('Error Details (Development Only)')}</span>
                        {showDetails ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </button>
                    
                    {showDetails && (
                        <div style={{
                            marginTop: '1rem',
                            padding: '1rem',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontFamily: 'monospace',
                            overflow: 'auto',
                            maxHeight: '400px'
                        }}>
                            {error && (
                                <div style={{ marginBottom: '1rem' }}>
                                    <strong style={{ color: '#dc2626' }}>{t('Error:')}</strong>
                                    <pre style={{ 
                                        marginTop: '0.5rem', 
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                        color: '#475569'
                                    }}>
                                        {error.toString()}
                                        {error.stack && `\n\n${error.stack}`}
                                    </pre>
                                </div>
                            )}
                            {errorInfo && errorInfo.componentStack && (
                                <div>
                                    <strong style={{ color: '#dc2626' }}>{t('Component Stack:')}</strong>
                                    <pre style={{ 
                                        marginTop: '0.5rem', 
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                        color: '#475569'
                                    }}>
                                        {errorInfo.componentStack}
                                    </pre>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default ErrorPage;