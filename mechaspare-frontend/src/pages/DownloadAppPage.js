import React from 'react';
import { Link } from 'react-router-dom';
import { Apple, Smartphone } from 'lucide-react';
import Button from '../components/UI/Button';
import './ServiceHistoryPage.scss'; // Reusing styles for layout
const DownloadAppPage = () => {
return (
<div className="service-history-page">
<div className="page-header">
<h2>Get the MechaSpare App</h2>
<p>Enjoy our full range of features on the go. Available for iOS and Android.</p>
</div>
<div className="empty-state">
<h3>Mobile App Coming Soon!</h3>
<p>We're putting the final touches on our mobile experience. It will be available on the App Store and Google Play Store very soon!</p>
<div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginTop: '1rem' }}>
<Button variant="special" size="large" disabled leftIcon={<Apple size={20}/>}>
App Store
</Button>
<Button variant="special" size="large" disabled leftIcon={<Smartphone size={20}/>}>
Play Store
</Button>
</div>
</div>
</div>
);
};
export default DownloadAppPage;