import React, { useState, useEffect } from 'react';
import Login from './Login';
import Register from './Register';
import UserDashboard from './UserDashboard';
import AdminDashboard from './AdminDashboard'; // We will rebuild this file next!

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login'); // 'login' | 'register' | 'authenticated'

  // On mount, check if there is an active session token saved locally
  useEffect(() => {
    const savedUser = localStorage.getItem('sensys_current_user');
    if (savedUser) {
      setUser(JSON.parse(savedUser));
      setView('authenticated');
    }
  }, []);

  const handleLoginSuccess = (userData) => {
    setUser(userData);
    localStorage.setItem('sensys_current_user', JSON.stringify(userData));
    setView('authenticated');
  };

  const handleLogout = () => {
    localStorage.removeItem('sensys_current_user');
    setUser(null);
    setView('login');
  };

  if (view === 'login') {
    return <Login onLoginSuccess={handleLoginSuccess} onSwitchToRegister={() => setView('register')} />;
  }

  if (view === 'register') {
    return <Register onRegisterSuccess={() => setView('login')} onSwitchToLogin={() => setView('login')} />;
  }

  if (view === 'authenticated' && user) {
    // Route explicitly based on backend database seeded roles
    if (user.role === 'admin' || user.username === '24mp2281' || user.username === 'SENSYS_Admin') {
      return <AdminDashboard onLogout={handleLogout} username={user.username} />;
    }
    return <UserDashboard onLogout={handleLogout} username={user.username} />;
  }

  return <Login onLoginSuccess={handleLoginSuccess} onSwitchToRegister={() => setView('register')} />;
}