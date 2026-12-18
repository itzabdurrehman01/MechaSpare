// src/pages/PrivacyPolicyPage.js

import React from 'react';
import './LegalPages.scss'; // A new, shared stylesheet for all legal pages

const PrivacyPolicyPage = () => {
    return (
        <div className="legal-page">
            <div className="page-header">
                <h1>Privacy Policy</h1>
                <p>Last Updated: September 5, 2025</p>
            </div>

            <div className="legal-content">
                <p>Welcome to MechaSpare ("we," "our," "us"). We are committed to protecting your privacy. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you use our website and services (collectively, the "Services"). Please read this policy carefully. If you do not agree with the terms of this privacy policy, please do not access the site.</p>

                <section>
                    <h2>1. Collection of Your Information</h2>
                    <p>We may collect information about you in a variety of ways. The information we may collect on the Site includes:</p>
                    <ul>
                        <li><strong>Personal Data:</strong> Personally identifiable information, such as your name, shipping address, email address, and telephone number, and demographic information, such as your age, gender, hometown, and interests, that you voluntarily give to us when you register with the Site or when you choose to participate in various activities related to the Site, such as online chat and message boards.</li>
                        <li><strong>Location Data:</strong> We collect precise location data from your mobile device when you use our on-demand mechanic service. This is essential to connect you with nearby mechanics and track service progress. You can disable this at any time through your device's settings, but doing so will limit the functionality of our core services.</li>
                        <li><strong>Financial Data:</strong> Financial information, such as data related to your payment method (e.g., valid credit card number, card brand, expiration date) that we may collect when you purchase, order, return, exchange, or request information about our services from the Site. We store only very limited, if any, financial information that we collect. Otherwise, all financial information is stored by our payment processor.</li>
                    </ul>
                </section>

                <section>
                    <h2>2. Use of Your Information</h2>
                    <p>Having accurate information about you permits us to provide you with a smooth, efficient, and customized experience. Specifically, we may use information collected about you via the Site to:</p>
                    <ul>
                        <li>Create and manage your account.</li>
                        <li>Fulfill and manage purchases, orders, payments, and other transactions related to the Site.</li>
                        <li>Dispatch the nearest available mechanic to your location.</li>
                        <li>Email you regarding your account or order.</li>
                        <li>Increase the efficiency and operation of the Site.</li>
                        <li>Monitor and analyze usage and trends to improve your experience with the Site.</li>
                        <li>Notify you of updates to the Site and services.</li>
                    </ul>
                </section>

                <section>
                    <h2>3. Disclosure of Your Information</h2>
                    <p>We may share information we have collected about you in certain situations. Your information may be disclosed as follows:</p>
                    <ul>
                        <li><strong>To Service Providers (Mechanics):</strong> When you request a service, we will share your name, location, and vehicle issue with the mechanics on our platform to enable them to provide the service. We do not share your full contact details until a service is confirmed.</li>
                        <li><strong>By Law or to Protect Rights:</strong> If we believe the release of information about you is necessary to respond to legal process, to investigate or remedy potential violations of our policies, or to protect the rights, property, and safety of others, we may share your information as permitted or required by any applicable law, rule, or regulation.</li>
                    </ul>
                </section>
                
                <section>
                    <h2>Contact Us</h2>
                    <p>If you have questions or comments about this Privacy Policy, please contact us at: <a href="mailto:privacy@MechaSpare.com">privacy@MechaSpare.com</a></p>
                </section>
            </div>
        </div>
    );
};

export default PrivacyPolicyPage;