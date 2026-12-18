// src/pages/AboutPage.js

import React from 'react';
import { Link } from 'react-router-dom';
import { Building, Users, Target } from 'lucide-react';
import Button from '../components/UI/Button';
import './AboutPage.scss';

const AboutPage = () => {
    return (
        <div className="about-page">
            <div className="page-header">
                <h2>About MechaSpare</h2>
                <p>Our mission is to keep the world moving by providing fast, reliable, and transparent roadside assistance for everyone, everywhere.</p>
            </div>

            <div className="about-content">
                <div className="about-section">
                    <div className="about-icon-wrapper">
                        <Building size={40} />
                    </div>
                    <h3>Our Story</h3>
                    <p>Founded by a team of passionate automotive experts and tech innovators, MechaSpare was born from a simple idea: getting help for a vehicle breakdown should be as easy as ordering a ride. We saw a fragmented and often frustrating process for stranded drivers and knew we could build a better way. Today, we're a fast-growing network connecting thousands of drivers with trusted, professional mechanics every day.</p>
                </div>
                <div className="about-section">
                     <div className="about-icon-wrapper">
                        <Target size={40} />
                    </div>
                    <h3>Our Mission</h3>
                    <p>To build the world's most reliable and accessible platform for automotive services. We are committed to using technology to provide peace of mind on the road through transparent pricing, real-time tracking, and a vetted network of expert mechanics. Your safety and satisfaction are the fuel that drives us forward.</p>
                </div>
                 <div className="about-section">
                     <div className="about-icon-wrapper">
                        <Users size={40} />
                    </div>
                    <h3>Join Our Team</h3>
                    <p>We're always looking for talented individuals who share our passion for innovation and service. If you want to help shape the future of roadside assistance, we'd love to hear from you.</p>
                    <Link to="/careers">
                        <Button variant="outline">View Open Positions</Button>
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default AboutPage;