// src/pages/ContactPage.js

import React from 'react';
import { Phone, Mail, MapPin } from 'lucide-react';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import './ContactPage.scss';

const ContactPage = () => {
    const handleSubmit = (e) => {
        e.preventDefault();
        // Here you would typically handle form submission
        alert("Thank you for your message! We will get back to you shortly.");
    };

    return (
        <div className="contact-page">
            <div className="page-header">
                <h2>Contact Us</h2>
                <p>We're here to help. Reach out to us with any questions or concerns.</p>
            </div>
            <div className="contact-container">
                <div className="contact-info">
                    <h3>Get in Touch</h3>
                    <p>Our team is available 24/7 to assist you. Whether you have a question about our services, a partnership inquiry, or need support, we're ready to answer.</p>
                    <div className="info-item">
                        <Phone />
                        <span>+92-300-1234567</span>
                    </div>
                    <div className="info-item">
                        <Mail />
                        <span>support@mechalink.com</span>
                    </div>
                    <div className="info-item">
                        <MapPin />
                        <span>Karachi, Pakistan</span>
                    </div>
                </div>
                <div className="contact-form-container">
                    <h3>Send us a Message</h3>
                    <form onSubmit={handleSubmit} className="contact-form">
                        <InputField label="Full Name" name="name" required />
                        <InputField label="Email" name="email" type="email" required />
                        <InputField label="Subject" name="subject" required />
                        <div className="form-group">
                           <label htmlFor="message">Message</label>
                           <textarea id="message" name="message" rows="5" required></textarea>
                        </div>
                        <Button type="submit" variant="primary" fullWidth>Submit</Button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default ContactPage;