// src/components/Map/LiveMap.js
//
// Map used across the booking flow.
//  - pickMode: a fixed pin in the centre; panning the map chooses the spot
//  - markers: customer / mechanic / job markers (mechanic markers glide when they move)
//  - route: [lat, lng] path drawn as a line
//  - fit: positions the view should keep in frame
//  - follow: a moving position to stay close to (turn-by-turn directions); dragging calls onUserMove
// Tiles follow the app theme (OpenStreetMap, filtered for dark mode).

import React, { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useThemeStore } from '../../stores/themeStore';
import './LiveMap.scss';

// Standard OpenStreetMap tiles; dark mode re-colours them with a CSS filter.
const TILE_URL = process.env.REACT_APP_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const radarIcon = L.divIcon({ className: 'mk mk-radar', html: '<span></span><span></span><span></span>', iconSize: [0, 0] });

const icon = (type, label, heading = 0) => {
  if (type === 'driver') {
    return L.divIcon({
      className: 'mk mk-mech mk-driver',
      html: `<span class="mk-driver__arrow"><svg viewBox="0 0 24 24" width="28" height="28" style="transform:rotate(${Number(heading) || 0}deg)"><path d="M12 2 19 21 12 17 5 21Z"/></svg></span>`,
      iconSize: [44, 44],
      iconAnchor: [22, 22],
    });
  }
  if (type === 'customer') {
    return L.divIcon({ className: 'mk mk-customer', html: '<span class="mk-customer__dot"></span>', iconSize: [26, 26], iconAnchor: [13, 13] });
  }
  if (type === 'job') {
    return L.divIcon({
      className: 'mk mk-job',
      html: `<span class="mk-job__pin">${esc(label || '')}</span>`,
      iconSize: [80, 34],
      iconAnchor: [40, 34],
    });
  }
  // mechanic
  return L.divIcon({
    className: 'mk mk-mech',
    html: `<span class="mk-mech__body"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg></span>${label ? `<span class="mk-mech__label">${esc(label)}</span>` : ''}`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
};

// Moves the view when `center` is changed by the app (search, locate),
// and reports the centre when the user pans in pick mode.
const Controller = ({ center, centerKey, zoom, pickMode, onCenterChange, onDragStart, fit, fitKey, fitPadding, follow, onUserMove }) => {
  const map = useMap();
  const firstFit = useRef(true);

  // Leaflet measures its container once; re-measure when the layout changes
  // (sidebars, responsive breakpoints) so tiles and fitBounds stay correct.
  useEffect(() => {
    const el = map.getContainer();
    if (!('ResizeObserver' in window)) return undefined;
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);

  useEffect(() => {
    if (center) map.flyTo(center, zoom || map.getZoom(), { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerKey]);

  useEffect(() => {
    if (!fit || fit.length === 0) return;
    if (fit.length === 1) { map.setView(fit[0], Math.max(map.getZoom(), 15)); return; }
    const pad = fitPadding || {};
    map.fitBounds(L.latLngBounds(fit), {
      paddingTopLeft: pad.topLeft || [70, 70],
      paddingBottomRight: pad.bottomRight || [70, 70],
      maxZoom: 16,
      animate: !firstFit.current,
    });
    firstFit.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const followKey = follow ? follow.join(',') : '';
  useEffect(() => {
    if (!followKey) return;
    const zoom = Math.max(map.getZoom(), 17);
    // Keep the driver a little below the middle, to see more of the road ahead.
    const spot = map.project(followKey.split(',').map(Number), zoom).subtract([0, map.getSize().y * 0.08]);
    map.setView(map.unproject(spot, zoom), zoom, { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followKey]);

  useMapEvents({
    dragstart: () => { if (pickMode && onDragStart) onDragStart(); if (onUserMove) onUserMove(); },
    moveend: () => {
      if (!pickMode || !onCenterChange) return;
      const c = map.getCenter();
      onCenterChange([c.lat, c.lng]);
    },
  });
  return null;
};

const LiveMap = ({
  center,
  centerKey,
  zoom = 15,
  pickMode = false,
  picking = false,
  onCenterChange,
  onDragStart,
  markers = [],
  route,
  fit,
  fitPadding,
  pulseAt,
  onMarkerClick,
  className = '',
  follow,
  onUserMove,
  layers, // extra Leaflet layers drawn inside the map (circles, polygons)
  children, // overlays drawn on top of the map (outside Leaflet)
}) => {
  const theme = useThemeStore((s) => s.theme);
  className = `${className} live-map--${theme}`;
  const initialCenter = useRef(center || [33.6844, 73.0479]);
  const fitKey = useMemo(() => (fit || []).map((p) => p && p.map((n) => n.toFixed(3)).join(',')).join('|'), [fit]);

  return (
    <div className={`live-map ${className}`}>
      <MapContainer
        center={initialCenter.current}
        zoom={zoom}
        zoomControl={false}
        attributionControl
        className="live-map__canvas"
      >
        <TileLayer url={TILE_URL} attribution={ATTRIBUTION} maxZoom={19} />
        <Controller
          center={center}
          centerKey={centerKey}
          zoom={zoom}
          pickMode={pickMode}
          onCenterChange={onCenterChange}
          onDragStart={onDragStart}
          fit={fit}
          fitKey={fitKey}
          fitPadding={fitPadding}
          follow={follow}
          onUserMove={onUserMove}
        />
        {route && route.length > 1 && (
          <>
            <Polyline positions={route} pathOptions={{ className: 'live-map__route-casing', weight: 9 }} />
            <Polyline positions={route} pathOptions={{ className: 'live-map__route', weight: 5 }} />
          </>
        )}
        {pulseAt && (
          <>
            <Circle center={pulseAt} radius={900} pathOptions={{ className: 'live-map__search-area', weight: 1 }} />
            <Marker position={pulseAt} icon={radarIcon} interactive={false} zIndexOffset={-100} />
          </>
        )}
        {markers.filter((m) => m && Array.isArray(m.position)).map((m) => (
          <Marker
            key={m.id}
            position={m.position}
            icon={icon(m.type, m.label, m.heading)}
            zIndexOffset={m.type === 'customer' ? 500 : 0}
            eventHandlers={onMarkerClick ? { click: () => onMarkerClick(m) } : undefined}
          />
        ))}
        {layers}
      </MapContainer>

      {pickMode && (
        <div className={`live-map__pin ${picking ? 'is-lifted' : ''}`} aria-hidden="true">
          <span className="live-map__pin-head" />
          <span className="live-map__pin-stick" />
          <span className="live-map__pin-shadow" />
        </div>
      )}
      {children}
    </div>
  );
};

export default LiveMap;
