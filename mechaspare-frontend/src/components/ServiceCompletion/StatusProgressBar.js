// src/components/ServiceCompletion/StatusProgressBar.js

import React from 'react';
import './StatusProgressBar.scss';

const StatusProgressBar = ({ currentStatus }) => {
  const statuses = ['Assigned', 'En Route', 'Arrived', 'Completed'];
  const currentIndex = statuses.indexOf(currentStatus);

  return (
    <div className="status-progress-bar">
      {statuses.map((status, index) => (
        <React.Fragment key={status}>
          <div className="status-node-wrapper">
            <div className={`status-node ${index <= currentIndex ? 'completed' : ''}`}>
              {index < currentIndex && '✔'}
            </div>
            <span className={`status-label ${index <= currentIndex ? 'completed' : ''}`}>
              {status}
            </span>
          </div>
          {index < statuses.length - 1 && <div className={`connector ${index < currentIndex ? 'completed' : ''}`}></div>}
        </React.Fragment>
      ))}
    </div>
  );
};

export default StatusProgressBar;