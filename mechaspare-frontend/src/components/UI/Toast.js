// src/components/UI/Toast.js
import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, AlertTriangle, Info, XCircle } from 'lucide-react';
import './Toast.scss';
import { useT } from '../../i18n';

const icons = {
    success: <CheckCircle />,
    error: <XCircle />,
    warning: <AlertTriangle />,
    info: <Info />,
};

const Toast = ({ message, type }) => {
  const t = useT();
    return (
        <motion.div
            className={`toast toast-${type}`}
            initial={{ opacity: 0, y: 50, scale: 0.3 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
        >
            <div className="toast-icon">{icons[type]}</div>
            <p>{t(message)}</p>
        </motion.div>
    );
};

export default Toast;