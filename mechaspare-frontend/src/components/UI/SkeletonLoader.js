import React from 'react';
import './SkeletonLoader.scss';

const SkeletonLoader = ({ type = 'row' }) => {
    if (type === 'card') {
        return (
            <div className="skeleton-card">
                <div className="skeleton-line title"></div>
                <div className="skeleton-line text"></div>
                <div className="skeleton-line text short"></div>
            </div>
        );
    }

    return (
        <div className="skeleton-row">
            <div className="skeleton-line"></div>
            <div className="skeleton-line"></div>
            <div className="skeleton-line"></div>
            <div className="skeleton-line short"></div>
        </div>
    );
};

export default SkeletonLoader;