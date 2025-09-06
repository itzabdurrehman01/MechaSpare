// src/components/Layout/MapPanelLayout.js

import React from 'react';
import './MapPanelLayout.scss';

const MapPanelLayout = ({ panelContent, mapContent }) => {
  return (
    <div className="map-panel-layout">
      <div className="panel-container">
        {panelContent}
      </div>
      <div className="map-container">
        {mapContent}
      </div>
    </div>
  );
};

export default MapPanelLayout;