// src/components/Map/InteractiveMap.js

import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Car, MapPin, User } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import './InteractiveMap.scss';

// ✅ Fix Leaflet marker icon paths (bundled files)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

// Custom Icons
const createCustomIcon = (IconComponent, color) => {
  const iconMarkup = renderToStaticMarkup(
    <div style={{ 
      backgroundColor: 'white', 
      borderRadius: '50%', 
      padding: '5px', 
      border: `2px solid ${color}`,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '32px',
      height: '32px',
      boxShadow: '0 2px 5px rgba(0,0,0,0.3)'
    }}>
      <IconComponent size={20} color={color} />
    </div>
  );

  return L.divIcon({
    className: 'custom-map-icon',
    html: iconMarkup,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16]
  });
};

const userIcon = createCustomIcon(User, '#2563eb'); // Blue
const mechanicIcon = createCustomIcon(Car, '#dc2626'); // Red
const targetIcon = createCustomIcon(MapPin, '#16a34a'); // Green

// 📍 Recenter controller (button + auto fly-to on load)
const RecenterController = ({ center }) => {
  const map = useMap();

  const handleRecenter = () => {
    if (center && typeof center.lat === "number" && typeof center.lng === "number") {
      map.flyTo([center.lat, center.lng], 14);
    }
  };

  React.useEffect(() => {
    if (center && typeof center.lat === "number" && typeof center.lng === "number") {
      map.setView([center.lat, center.lng], 14);
    }
  }, [center, map]);

  return (
    <button onClick={handleRecenter} className="recenter-btn" title="Center on my location">
      <LocateFixed size={20} />
    </button>
  );
};

const InteractiveMap = React.memo(({ userLocation, mechanics = [], targetLocation, onMarkerClick }) => {
  const isValidLocation =
    userLocation &&
    typeof userLocation.lat === "number" &&
    typeof userLocation.lng === "number";

  // ✅ Fallback to Islamabad if user location not found
  const center = isValidLocation ? [userLocation.lat, userLocation.lng] : [33.6844, 73.0479];

  return (
    <div className="interactive-map-wrapper">
      <MapContainer 
        center={center}
        zoom={14}
        scrollWheelZoom={true} 
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* ✅ User marker */}
        {isValidLocation && (
          <Marker position={[userLocation.lat, userLocation.lng]} icon={userIcon}>
            <Popup>Your Location</Popup>
          </Marker>
        )}

        {/* ✅ Target marker (e.g. Job Location) */}
        {targetLocation &&
         typeof targetLocation.lat === "number" &&
         typeof targetLocation.lng === "number" && (
          <Marker position={[targetLocation.lat, targetLocation.lng]} icon={targetIcon}>
            <Popup>Job Location</Popup>
          </Marker>
        )}

        {/* ✅ Mechanics markers */}
        {mechanics.map(mech => (
          mech.location &&
          typeof mech.location.lat === "number" &&
          typeof mech.location.lng === "number" && (
            <Marker 
              key={mech.id} 
              position={[mech.location.lat, mech.location.lng]}
              eventHandlers={{ click: () => onMarkerClick(mech) }}
              icon={mechanicIcon}
            >
              <Popup>{mech.name}</Popup>
            </Marker>
          )
        ))}

        {/* 📍 Recenter button */}
        <RecenterController center={userLocation} />
      </MapContainer>
    </div>
  );
});

export default InteractiveMap;
