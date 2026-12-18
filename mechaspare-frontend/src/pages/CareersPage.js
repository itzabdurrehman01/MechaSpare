// src/pages/CareersPage.js
import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import Button from '../components/UI/Button';
import './CareersPage.scss'; // A dedicated stylesheet for this page
import { BrainCircuit, Rocket, HeartHandshake } from 'lucide-react';

const CareersPage = () => {
    return (
        <div className="careers-page">
            <div className="page-header">
                <h1>Work With Us</h1>
                <p>Help us build the future of roadside assistance and revolutionize the automotive service industry.</p>
            </div>

            <div className="values-section">
                <motion.div className="value-card" whileHover={{ y: -10 }}>
                    <BrainCircuit size={40} />
                    <h3>Innovate Fearlessly</h3>
                    <p>We tackle complex problems with cutting-edge technology to create simple, elegant solutions for our users.</p>
                </motion.div>
                 <motion.div className="value-card" whileHover={{ y: -10 }}>
                    <Rocket size={40} />
                    <h3>Drive with Purpose</h3>
                    <p>Our mission is to provide peace of mind on the road. Every line of code and every decision impacts real people in need.</p>
                </motion.div>
                 <motion.div className="value-card" whileHover={{ y: -10 }}>
                    <HeartHandshake size={40} />
                    <h3>Customer First</h3>
                    <p>We are obsessed with creating a trustworthy and supportive experience for every driver and every mechanic on our platform.</p>
                </motion.div>
            </div>
            
            <div className="open-positions">
                <h2>Open Positions</h2>
                <div className="job-listing">
                    <p>We are growing fast and will be posting new job opportunities soon. If you are passionate about what we do, we'd love to hear from you.</p>
                    <Link to="/contact">
                        <Button variant="primary" size="large">Get in Touch</Button>
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default CareersPage;