import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import Button from './Button';
import './Navbar.scss';

const Navbar = () => {
    const { isAuthenticated, user, logout } = useAuth();

    return (
        <header className="main-navbar">
            <div className="navbar-container">
                <Link to="/" className="navbar-brand">
                    MechaSpare
                </Link>
                <nav className="navbar-nav">
                    {isAuthenticated ? (
                        <>
                            <span className="navbar-user">Hello, {user.name.split(' ')[0]}</span>
                            <NavLink to="/history" className="nav-link">My Services</NavLink>
                            <NavLink to="/profile" className="nav-link">Profile</NavLink>
                            <button onClick={logout} className="nav-link-button">Logout</button>
                        </>
                    ) : (
                        <>
                            <NavLink to="/support" className="nav-link">Support</NavLink>
                            <NavLink to="/auth" className="nav-link">Login</NavLink>
                            <Link to="/auth">
                                <Button variant="primary">Sign Up</Button>
                            </Link>
                        </>
                    )}
                </nav>
            </div>
        </header>
    );
};

export default Navbar;