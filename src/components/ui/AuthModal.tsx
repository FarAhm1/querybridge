
import React, { useState } from 'react';
import { supabase } from '../../logic/supabaseClient';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Color scheme for light/dark mode
  const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const modalBg = isDark ? '#222' : '#fff';
  const textColor = isDark ? '#f5f5f5' : '#222';
  const inputBg = isDark ? '#333' : '#f9f9f9';
  const borderColor = isDark ? '#444' : '#ccc';

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isSignup) {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // Close modal when clicking outside
  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={handleBackdropClick}>
      <div className="modal" style={{ background: modalBg, color: textColor }}>
        <h2 style={{ color: textColor }}>{isSignup ? 'Sign Up' : 'Login'}</h2>
        <form onSubmit={handleAuth}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            style={{ background: inputBg, color: textColor, border: `1px solid ${borderColor}`, borderRadius: 6, padding: '0.5rem', width: '100%', marginBottom: '1rem' }}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            style={{ background: inputBg, color: textColor, border: `1px solid ${borderColor}`, borderRadius: 6, padding: '0.5rem', width: '100%', marginBottom: '1rem' }}
          />
          {error && <div className="error" style={{ color: 'red', marginBottom: '0.5rem' }}>{error}</div>}
          <button type="submit" disabled={loading} style={{ width: '100%', padding: '0.75rem', borderRadius: 6, background: '#3182ce', color: '#fff', border: 'none', fontWeight: 'bold', cursor: 'pointer', marginBottom: '0.5rem' }}>
            {loading ? 'Processing...' : isSignup ? 'Sign Up' : 'Login'}
          </button>
        </form>
        <button onClick={() => setIsSignup(!isSignup)} style={{ width: '100%', padding: '0.5rem', borderRadius: 6, background: 'transparent', color: textColor, border: `1px solid ${borderColor}`, cursor: 'pointer', marginBottom: '0.5rem' }}>
          {isSignup ? 'Already have an account? Login' : "Don't have an account? Sign Up"}
        </button>
        <button onClick={onClose} style={{ width: '100%', padding: '0.5rem', borderRadius: 6, background: '#e53e3e', color: '#fff', border: 'none', cursor: 'pointer' }}>
          Close
        </button>
      </div>
      <style>{`
        .modal-backdrop {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0,0,0,0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }
        .modal {
          padding: 2rem;
          border-radius: 8px;
          min-width: 320px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        }
        .error {
          color: red;
          margin: 0.5rem 0;
        }
        button {
          margin-top: 0.5rem;
        }
      `}</style>
    </div>
  );
};

export default AuthModal;
