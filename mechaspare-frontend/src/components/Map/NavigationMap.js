// src/components/Map/NavigationMap.js
//
// Directions inside MechaSpare: the map follows the mechanic to the customer, with
// the next turn on top, and time and distance left at the bottom.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, CornerUpLeft, CornerUpRight, ArrowUpLeft, ArrowUpRight, Undo2, RotateCw, Flag, LocateFixed, Volume2, VolumeX, Map as MapIcon } from 'lucide-react';
import LiveMap from './LiveMap';
import useNavigation from '../../hooks/useNavigation';
import { roadDistance, turnText } from '../../utils/navigation';
import { useLanguageStore, useT } from '../../i18n';
import './NavigationMap.scss';

const ICONS = {
  left: CornerUpLeft, 'sharp left': CornerUpLeft, 'slight left': ArrowUpLeft,
  right: CornerUpRight, 'sharp right': CornerUpRight, 'slight right': ArrowUpRight,
  uturn: Undo2, roundabout: RotateCw, arrive: Flag,
};
const HERE = 60; // metres: close enough to look for the car

const voiceFor = (lang) => (window.speechSynthesis?.getVoices() || []).find((v) => v.lang.toLowerCase().startsWith(lang));

const useKeepScreenOn = () => {
  useEffect(() => {
    let lock = null;
    let over = false;
    const hold = async () => {
      if (document.hidden || !navigator.wakeLock) return;
      try { lock = await navigator.wakeLock.request('screen'); if (over) lock.release(); } catch { /* not allowed on this phone */ }
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { over = true; document.removeEventListener('visibilitychange', hold); lock?.release().catch(() => {}); };
  }, []);
};

const NavigationMap = ({ position, target, live, markers = [], dropOff = false }) => {
  const t = useT();
  const lang = useLanguageStore((s) => s.lang);
  const { route, now, lost } = useNavigation(true, position, target);
  const [view, setView] = useState('follow'); // 'follow' the driver, the 'whole' route, or 'free' after dragging
  const [voices, setVoices] = useState(() => !!voiceFor(lang));
  const [speaking, setSpeaking] = useState(false);
  const said = useRef('');
  useKeepScreenOn();

  // Phones load their voices late, and many have none for Urdu.
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return undefined;
    const check = () => setVoices(!!voiceFor(lang));
    check();
    synth.addEventListener?.('voiceschanged', check);
    return () => { synth.removeEventListener?.('voiceschanged', check); synth.cancel(); };
  }, [lang]);

  const near = !!now && now.left < HERE && !lost;
  const text = near ? (dropOff ? t('You’re at the drop-off') : t('You’re at the customer’s place')) : lost ? t('Finding a new way…') : turnText(t, now?.turn, dropOff);
  const turnIn = !near && !lost && now?.turn ? roadDistance(t, now.turnIn) : null;

  // Said once ahead of a turn and once at it.
  const stage = near ? 'here' : !now?.turn || lost ? '' : now.turnIn < 60 ? 'now' : now.turnIn < 400 ? 'soon' : '';
  const key = stage && `${now.turn?.at}:${stage}`;
  useEffect(() => {
    if (!speaking || !key || said.current === key) return;
    said.current = key;
    const line = new SpeechSynthesisUtterance(stage === 'soon' ? t('In {distance}: {turn}', { distance: turnIn, turn: text }) : text);
    line.voice = voiceFor(lang);
    line.lang = line.voice?.lang || lang;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(line);
  }, [speaking, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const heading = now ? Math.round(now.bearing / 5) * 5 : 0;
  const all = useMemo(() => [...markers, ...(position ? [{ id: 'me', type: 'driver', position, heading }] : [])], [markers, position, heading]);
  const fit = useMemo(() => (view === 'whole' || !position ? [target, ...(position ? [position] : [])] : null), [view, position, target]);
  const Icon = near ? Flag : ICONS[now?.turn?.kind] || ArrowUp;
  const arrives = now && new Date(Date.now() + now.minutes * 60_000).toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit' });

  return (
    <LiveMap
      center={position || target}
      markers={all}
      route={route?.path}
      fit={fit}
      fitPadding={{ topLeft: [50, 130], bottomRight: [50, 110] }}
      follow={view === 'follow' ? position : null}
      onUserMove={() => setView('free')}
      className="navmap"
    >
      <div className="navmap__turn" role="status">
        <Icon size={38} strokeWidth={2.6} aria-hidden="true" />
        <div>
          {turnIn && <strong>{turnIn}</strong>}
          <span>{!position ? t('Finding where you are…') : !route ? t('Finding the way…') : text}</span>
        </div>
      </div>

      <div className="navmap__tools">
        {voices && (
          <button type="button" aria-pressed={speaking} aria-label={t('Spoken directions')} onClick={() => { said.current = ''; if (speaking) window.speechSynthesis.cancel(); setSpeaking(!speaking); }}>
            {speaking ? <Volume2 size={22} /> : <VolumeX size={22} />}
          </button>
        )}
        <button type="button" aria-pressed={view === 'whole'} aria-label={t('Show the whole way')} onClick={() => setView(view === 'whole' ? 'follow' : 'whole')}><MapIcon size={22} /></button>
      </div>

      <div className="navmap__bar">
        {now && !near && (
          <div className="navmap__left">
            <strong>{t('{n} min', { n: now.minutes })}</strong>
            <span>{roadDistance(t, now.left)}</span>
            <span>{t('there at {time}', { time: arrives })}</span>
          </div>
        )}
        {view !== 'follow' && position && <button type="button" onClick={() => setView('follow')}><LocateFixed size={20} /> {t('Follow me')}</button>}
      </div>
      {!live && position && <p className="navmap__note">{t('Showing your last known place until GPS answers.')}</p>}
    </LiveMap>
  );
};

export default NavigationMap;
