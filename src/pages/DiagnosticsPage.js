// src/pages/DiagnosticsPage.js
import React from 'react';
import { motion } from 'framer-motion';
import { Bluetooth, Upload, Mic, AlertTriangle } from 'lucide-react';
import Button from '../components/UI/Button';
import './DiagnosticsPage.scss';

const DiagnosticsPage = () => {
    return (
        <div className="diagnostics-page">
            <div className="page-header">
                <h2>Smart Diagnostics</h2>
                <p>Use our intelligent tools to understand your vehicle's health better.</p>
            </div>

            <div className="diagnostics-layout">
                <motion.div className="diagnostic-card" whileHover={{ y: -10 }}>
                    <Bluetooth size={40} />
                    <h3>Vehicle Health Scan (OBD-II)</h3>
                    <p>Connect your Bluetooth OBD-II scanner to read engine fault codes directly. Share them with a mechanic for a faster, more accurate diagnosis.</p>
                    <Button variant="primary">Connect Scanner</Button>
                </motion.div>

                <motion.div className="diagnostic-card" whileHover={{ y: -10 }}>
                    <AlertTriangle size={40} />
                    <h3>AI Diagnostic Assistant</h3>
                    <p>Don't know what's wrong? Describe the symptom, upload a photo of the issue, or record the sound your car is making.</p>
                    <div className="ai-actions">
                        <Button variant="outline"><Upload size={16}/> Upload Photo/Video</Button>
                        <Button variant="outline"><Mic size={16}/> Record a Sound</Button>
                    </div>
                </motion.div>
            </div>
        </div>
    );
};

export default DiagnosticsPage;