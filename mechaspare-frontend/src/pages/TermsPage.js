// src/pages/TermsPage.js
import React from 'react';
import LegalNav from '../components/Layout/LegalNav';
import './LegalPages.scss'; // Using the same shared stylesheet

const TermsPage = () => {
    return (
        <div className="legal-page">
            <div className="page-header">
                <h1>Terms of Service</h1>
                <p>Last updated 25 December 2026</p>
            </div>

            <LegalNav />

            <div className="legal-content">
                <section>
                    <h2>1. Agreement to Terms</h2>
                    <p>By using the MechaSpare services, you agree to be bound by these Terms of Service. If you do not agree to these terms, do not use our services. We reserve the right to make changes to these Terms at any time.</p>
                </section>

                <section>
                    <h2>2. The Services</h2>
                    <p>MechaSpare provides a technology platform that connects users with independent third-party mechanics and spare parts providers. YOU ACKNOWLEDGE THAT MechaSpare DOES NOT PROVIDE MECHANIC OR REPAIR SERVICES ITSELF. All such services are provided by independent third-party contractors who are not employed by MechaSpare.</p>
                </section>

                <section>
                    <h2>3. User Accounts</h2>
                    <p>You must register for and maintain an active personal user account to use most aspects of the Services. You must be at least 18 years of age. You are responsible for all activity that occurs under your account, and you agree to maintain the security and secrecy of your account username and password at all times.</p>
                </section>

                <section>
                    <h2>4. User Conduct</h2>
                    <p>You agree to not use the Services to cause nuisance, annoyance, inconvenience, or property damage, whether to the Third-Party Provider or any other party. In certain instances, you may be asked to provide proof of identity to access or use the Services, and you agree that you may be denied access to or use of the Services if you refuse to provide proof of identity.</p>
                </section>

                <section>
                    <h2>5. Extra Costs, Cancelling and Repair Guarantee</h2>
                    <p>The agreed price changes only if the customer approves an extra cost in the app. Work starts when the customer gives the mechanic the start code. A cancellation is late if a customer cancels after the mechanic has set off, or a mechanic cancels after taking the job. After several late cancellations in 30 days an account is paused for a day, and for longer if it happens again. If mechanics report that nobody was at the car, the customer may be unable to book for 7 days, or 30 days once our team has confirmed it. Anyone who thinks a report is wrong can contact us. The emergency button alerts our team but is not an emergency service: in danger, call 1122 or 15. If the same problem comes back within the guarantee period shown on the job, the mechanic who did the repair is expected to fix it again free of charge. Jump starts, check-ups, fuel delivery and towing are not covered, and new faults are not part of the guarantee.</p>
                </section>

                 <section>
                    <h2>6. Returning Parts</h2>
                    <p>Parts can be sent back within the return period shown on the order, counted from delivery, if they do not fit and have not been installed, or if they are wrong or damaged. Ask for the return in the app before sending anything. Our team accepts or refuses it and explains why. Once the parts reach us and we have checked them, we refund the agreed amount to the original online payment or as MechaSpare credit. Cash and transfer payments are refunded as credit.</p>
                </section>

                <section>
                    <h2>7. Disclaimer</h2>
                    <p>The services are provided "as is" and "as available." MechaSpare disclaims all representations and warranties, express, implied, or statutory, not expressly set out in these terms, including the implied warranties of merchantability, fitness for a particular purpose, and non-infringement. In addition, MechaSpare makes no representation, warranty, or guarantee regarding the reliability, timeliness, quality, suitability, or availability of the services or any services requested through the use of the platform.</p>
                </section>
            </div>
        </div>
    );
};

export default TermsPage;