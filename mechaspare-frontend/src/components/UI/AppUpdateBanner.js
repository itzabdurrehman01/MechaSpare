// src/components/UI/AppUpdateBanner.js
// Inside the Android app: offers the newer version when there is one.
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import api from '../../services/apiService';
import { getAndroidBuild } from '../../native';
import './AppUpdateBanner.scss';
import { useT } from '../../i18n';

const LATER = 'mechaspare-update-later'; // the build someone chose to skip for now

const AppUpdateBanner = () => {
  const t = useT();
  const [app, setApp] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const build = await getAndroidBuild();
      if (!build) return;
      const latest = (await api.get('/app/latest')).data.android;
      if (live && latest?.build > build && localStorage.getItem(LATER) !== String(latest.build)) setApp(latest);
    })().catch(() => {});
    return () => { live = false; };
  }, []);
  if (!app) return null;
  return (
    <div className="app-update" role="status">
      <p><strong>{t('A new version of the app is ready.')}</strong>{' '}{t('Download it, then open the file to update.')}</p>
      <a href={app.url} target="_blank" rel="noreferrer">{t('Update')}</a>
      <button type="button" aria-label={t('Not now')} onClick={() => { localStorage.setItem(LATER, String(app.build)); setApp(null); }}><X size={20} /></button>
    </div>
  );
};

export default AppUpdateBanner;
