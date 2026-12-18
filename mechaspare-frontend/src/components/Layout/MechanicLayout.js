// src/components/Layout/MechanicLayout.js

import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Briefcase, BarChart2, Banknote, User, Star, LifeBuoy, Power } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import logo from '../../assets/images/logo.PNG';
import './MechanicLayout.scss';

const sidebarLinkGroups = [
    {
        title: 'WORKSPACE',
        links: [
            { path: '/mechanic/dashboard', icon: <LayoutDashboard size={20} />, name: 'Dashboard' },
            { path: '/mechanic/jobs', icon: <Briefcase size={20} />, name: 'Job Opportunities' },
        ]
    },
    {
        title: 'BUSINESS',
        links: [
            { path: '/mechanic/earnings', icon: <BarChart2 size={20} />, name: 'Earnings' },
            { path: '/mechanic/payouts', icon: <Banknote size={20} />, name: 'Wallet & Payouts' },
        ]
    },
    {
        title: 'PROFILE',
        links: [
            { path: '/mechanic/profile', icon: <User size={20} />, name: 'My Profile' },
            { path: '/mechanic/reviews', icon: <Star size={20} />, name: 'My Reviews' },
        ]
    }
];

const pageTitles = {
    '/mechanic/dashboard': 'Dashboard',
    '/mechanic/jobs': 'Job Opportunities',
    '/mechanic/earnings': 'Earnings & Analytics',
    '/mechanic/payouts': 'Wallet & Payouts',
    '/mechanic/profile': 'Manage Your Profile',
    '/mechanic/reviews': 'Customer Ratings & Reviews',
    '/mechanic/support': 'Support Center',
};

const MechanicLayout = () => {
    const { user, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    
    const currentPageTitle = pageTitles[location.pathname] || 'Mechanic Portal';

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    return (
        <div className="mechanic-portal">
            <aside className="mechanic-sidebar">
                <div className="sidebar-header">
                    <img src={logo} alt="MechaSpare Logo" />
                    <span>Mechanic Portal</span>
                </div>
                <nav className="sidebar-nav">
                    {sidebarLinkGroups.map(group => (
                        <div key={group.title} className="nav-group">
                            <h4 className="nav-group-title">{group.title}</h4>
                            {group.links.map(link => (
                                <NavLink key={link.path} to={link.path} end>
                                    {link.icon}
                                    <span>{link.name}</span>
                                </NavLink>
                            ))}
                        </div>
                    ))}
                </nav>

                {/* --- THIS IS THE FIX --- */}
                {/* This is the permanent footer section in the sidebar */}
                <div className="sidebar-footer">
                    <NavLink to="/mechanic/support">
                        <LifeBuoy size={20} />
                        <span>Support</span>
                    </NavLink>
                    <button onClick={handleLogout} className="logout-button">
                        <Power size={20} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>
            <div className="mechanic-main">
                <header className="mechanic-header">
                    <div className="header-info">
                        <h2>{currentPageTitle}</h2>
                    </div>
                    <div className="header-user">
                        <label className="availability-toggle">
                            <input type="checkbox" defaultChecked />
                            <span className="slider"></span>
                            <span className="label">Online</span>
                        </label>
                        <span className="welcome-text">Welcome, <strong>{user?.name?.split(' ')[0]}</strong></span>
                    </div>
                </header>
                <main className="mechanic-content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

export default MechanicLayout;