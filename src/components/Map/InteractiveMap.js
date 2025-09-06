// src/components/Map/InteractiveMap.js

import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { LocateFixed } from 'lucide-react';
import './InteractiveMap.scss';

// ✅ Fix Leaflet marker icon paths for Webpack
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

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

const InteractiveMap = React.memo(({ userLocation, mechanics = [], onMarkerClick }) => {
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
          <Marker position={[userLocation.lat, userLocation.lng]}>
            <Popup>Your Location</Popup>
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
