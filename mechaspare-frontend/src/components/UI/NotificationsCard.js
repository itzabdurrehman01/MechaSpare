// src/components/UI/NotificationsCard.js
//
// variant="full":    the Notifications section in Settings (on/off, test).
// variant="prompt":  a one-line nudge where alerts help most. Hidden once
//                    notifications are on, unsupported, or dismissed.

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, BellRing, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import Button from './Button';
import {
  notificationState, enableNotifications, disableNotifications, sendTestNotification,
} from '../../services/notifications';
import './NotificationsCard.scss';

const isIphoneBrowser = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone && !window.Capacitor?.isNativePlatform?.();

const NotificationsCard = ({ variant = 'full', title, text, dismissKey }) => {
  const { showToast } = useToast();
  const t = useT();
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => !!(dismissKey && localStorage.getItem(`dismiss-${dismissKey}`)));

  const refresh = useCallback(() => notificationState().then(setState).catch(() => setState('unsupported')), []);
  useEffect(() => { refresh(); }, [refresh]);

  const turnOn = async () => {
    setBusy(true);
    try {
      await enableNotifications();
      showToast('Notifications are on for this device', 'success');
    } catch (e) {
      showToast(e.message || 'Could not turn on notifications', 'error');
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const turnOff = async () => {
    setBusy(true);
    await disableNotifications().catch(() => {});
    setBusy(false);
    showToast('Notifications are off for this device', 'success');
    refresh();
  };

  const test = async () => {
    setBusy(true);
    try {
      const delivered = await sendTestNotification();
      showToast(delivered ? 'Test sent. It should appear in a few seconds.' : 'No device received it. Try turning notifications off and on.', delivered ? 'success' : 'error');
    } catch (e) {
      showToast(e.message || 'Could not send a test', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'prompt') {
    if (dismissed || state !== 'off') return null;
    const dismiss = () => { if (dismissKey) localStorage.setItem(`dismiss-${dismissKey}`, '1'); setDismissed(true); };
    return (
      <div className="notify-prompt" role="region" aria-label={t('Notifications')}>
        <span className="notify-prompt__icon"><BellRing size={18} /></span>
        <div className="notify-prompt__text">
          <strong>{t(title)}</strong>
          {text && <span>{t(text)}</span>}
        </div>
        <button type="button" className="notify-prompt__on" onClick={turnOn} disabled={busy}>{busy ? t('Turning on…') : t('Turn on')}</button>
        {dismissKey && (
          <button type="button" className="notify-prompt__close" onClick={dismiss} aria-label={t('Not now')}><X size={16} /></button>
        )}
      </div>
    );
  }

  return (
    <div className="notify-card">
      <h2>{t('Notifications')}</h2>
      <p className="settings__lead">
        {t('Hear about new offers, your mechanic arriving, job updates and order deliveries, even when MechaSpare isn’t open.')}
      </p>

      {state === 'loading' && <p className="settings__lead">{t('Checking this device…')}</p>}

      {state === 'unsupported' && (
        <div className="notify-card__status">
          <BellOff size={20} />
          <p>
            {window.Capacitor?.isNativePlatform?.()
              ? t('Notifications aren’t available in this version of the app yet. Until then, offers and updates show here while the app is open.')
              : isIphoneBrowser()
              ? t('On iPhone, add MechaSpare to your home screen first (Share, then Add to Home Screen), open it from there, and turn notifications on.')
              : t('This browser can’t show notifications. Try Chrome, Edge, Firefox or Safari.')}
          </p>
        </div>
      )}

      {state === 'denied' && (
        <div className="notify-card__status">
          <BellOff size={20} />
          <p>{t('Notifications are blocked for MechaSpare. Allow them in your browser’s or phone’s settings, then come back here.')}</p>
        </div>
      )}

      {state === 'off' && (
        <div className="notify-card__status">
          <Bell size={20} />
          <p>{t('Notifications are off on this device.')}</p>
          <Button type="button" variant="primary" onClick={turnOn} disabled={busy}>{busy ? t('Turning on…') : t('Turn on notifications')}</Button>
        </div>
      )}

      {state === 'on' && (
        <div className="notify-card__status is-on">
          <BellRing size={20} />
          <p>{t('Notifications are on for this device.')}</p>
          <div className="notify-card__actions">
            <Button type="button" variant="secondary" onClick={test} disabled={busy}>{t('Send a test')}</Button>
            <button type="button" className="notify-card__off" onClick={turnOff} disabled={busy}>{t('Turn off')}</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationsCard;
