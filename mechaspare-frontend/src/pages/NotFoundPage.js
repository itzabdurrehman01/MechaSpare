import React from 'react';
import { Link } from 'react-router-dom';
import './NotFoundPage.scss';
import { useT } from '../i18n';

const NotFoundPage = () => {
  const t = useT();
  return (
    <div className="not-found-page">
      <h1>404</h1>
      <h2>{t('Page Not Found')}</h2>
      <p>{t('The page you are looking for does not exist.')}</p>
      <Link to="/" className="home-link">{t('Go back to Home')}</Link>
    </div>
  );
};

export default NotFoundPage;