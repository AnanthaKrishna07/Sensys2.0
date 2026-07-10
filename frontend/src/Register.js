import React, { useState } from 'react';
import { User, Lock, Mail, AlertTriangle, ShieldCheck } from 'lucide-react';

const API_BASE = process.env.REACT_APP_API_URL || "http://127.0.0.1:5000";

export default function Register({ onSwitchToLogin }) {
  // Form State
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // Status State
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    // 1. Client-side Input Validations
    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      setError('All fields are strictly required.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Verify entry parameters.');
      return;
    }

    if (password.length < 6) {
      setError('Password security boundary error: Must be at least 6 characters.');
      return;
    }

    setIsLoading(true);

    // 2. Network Payload Transmission
    try {
      const res = await fetch(`${API_BASE}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          username: username.trim(), 
          email: email.trim(), 
          password 
        })
      });

      const data = await res.json();

      if (!res.ok || data.status === 'error') {
        throw new Error(data.message || 'Registration transaction rejected.');
      }

      setSuccess('Account provisioned successfully.');
      setTimeout(() => {
        onSwitchToLogin();
      }, 1500);

    } catch (err) {
      setError(err.message || 'System connectivity failure with database router.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={styles.pageContainer}>
      <div style={styles.cardContainer}>
        
        {/* ================= LEFT BRAND PANEL ================= */}
        <div style={styles.leftPanel}>
          <h1 style={styles.brandTitle}>Hello, Friend!</h1>
          <p style={styles.brandSubtext}>
            Already have an account? Sign in to access your SENSYS dashboard.
          </p>
          <button 
            type="button" 
            onClick={onSwitchToLogin} 
            style={styles.switchButton}
          >
            SIGN IN
          </button>
        </div>

        {/* ================= RIGHT FORM PANEL ================= */}
        <div style={styles.rightPanel}>
          <h2 style={styles.formTitle}>Create Account</h2>

          {/* Error Banner */}
          {error && (
            <div style={styles.errorBanner}>
              <AlertTriangle size={18} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* Success Banner */}
          {success && (
            <div style={styles.successBanner}>
              <ShieldCheck size={18} style={{ flexShrink: 0 }} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleRegisterSubmit} style={styles.formGroup}>
            
            {/* Username Field */}
            <div style={styles.inputWrapper}>
              <User size={20} color="#9ca3af" style={styles.inputIcon} />
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={styles.textInput}
                disabled={isLoading}
                required
              />
            </div>

            {/* Email Field */}
            <div style={styles.inputWrapper}>
              <Mail size={20} color="#9ca3af" style={styles.inputIcon} />
              <input
                type="email"
                placeholder="Email Address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={styles.textInput}
                disabled={isLoading}
                required
              />
            </div>

            {/* Password Field */}
            <div style={styles.inputWrapper}>
              <Lock size={20} color="#9ca3af" style={styles.inputIcon} />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={styles.textInput}
                disabled={isLoading}
                required
              />
            </div>

            {/* Confirm Password Field */}
            <div style={styles.inputWrapper}>
              <Lock size={20} color="#9ca3af" style={styles.inputIcon} />
              <input
                type="password"
                placeholder="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={styles.textInput}
                disabled={isLoading}
                required
              />
            </div>

            {/* Submit Action */}
            <button
              type="submit"
              disabled={isLoading}
              style={{
                ...styles.submitButton,
                opacity: isLoading ? 0.7 : 1,
                cursor: isLoading ? 'not-allowed' : 'pointer'
              }}
            >
              {isLoading ? 'PROCESSING...' : 'REGISTER'}
            </button>

          </form>
        </div>

      </div>
    </div>
  );
}

/* ================= INTERFACE STYLES ================= */
const styles = {
  pageContainer: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
    fontFamily: '"Inter", "Segoe UI", sans-serif',
    padding: '20px'
  },
  cardContainer: {
    display: 'flex',
    width: '1000px',
    height: '600px',
    backgroundColor: '#ffffff',
    borderRadius: '24px',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
    overflow: 'hidden'
  },
  leftPanel: {
    flex: 1,
    background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    padding: '0 50px',
    color: '#ffffff',
    textAlign: 'center'
  },
  brandTitle: {
    fontSize: '42px',
    fontWeight: 800,
    margin: '0 0 16px 0',
    letterSpacing: '-0.5px'
  },
  brandSubtext: {
    fontSize: '15px',
    lineHeight: '1.6',
    opacity: 0.9,
    margin: '0 0 40px 0',
    maxWidth: '300px'
  },
  switchButton: {
    background: 'transparent',
    border: '2px solid #ffffff',
    color: '#ffffff',
    padding: '12px 36px',
    borderRadius: '30px',
    fontSize: '14px',
    fontWeight: 'bold',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    letterSpacing: '0.5px'
  },
  rightPanel: {
    width: '520px',
    backgroundColor: '#ffffff',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    padding: '0 60px',
    boxSizing: 'border-box'
  },
  formTitle: {
    fontSize: '32px',
    fontWeight: 800,
    color: '#111827',
    margin: '0 0 35px 0',
    textAlign: 'center',
    letterSpacing: '-0.5px'
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#fef2f2',
    border: '1px solid #fee2e2',
    color: '#ef4444',
    padding: '12px 16px',
    borderRadius: '12px',
    fontSize: '13px',
    marginBottom: '20px',
    fontWeight: 500,
    lineHeight: '1.4'
  },
  successBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#f0fdf4',
    border: '1px solid #dcfce7',
    color: '#16a34a',
    padding: '12px 16px',
    borderRadius: '12px',
    fontSize: '13px',
    marginBottom: '20px',
    fontWeight: 500
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px'
  },
  inputWrapper: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center'
  },
  inputIcon: {
    position: 'absolute',
    left: '16px',
    pointerEvents: 'none'
  },
  textInput: {
    width: '100%',
    padding: '14px 16px 14px 50px',
    borderRadius: '12px',
    border: '1px solid #d1d5db',
    fontSize: '15px',
    color: '#111827',
    backgroundColor: '#f9fafb',
    outline: 'none',
    boxSizing: 'border-box',
    transition: 'all 0.2s ease'
  },
  submitButton: {
    background: '#2563eb',
    color: '#ffffff',
    border: 'none',
    padding: '15px',
    borderRadius: '12px',
    fontSize: '15px',
    fontWeight: 'bold',
    transition: 'all 0.2s ease',
    marginTop: '12px',
    letterSpacing: '0.5px'
  }
};