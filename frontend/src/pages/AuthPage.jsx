import { useState } from 'react';
import { MessageCircle, Lock, Mail, User, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bio, setBio] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(name, email, password, bio);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-logo">
            <MessageCircle size={28} />
          </div>
          <h1>KsolvesChat</h1>
          <p>Real-Time One-to-One & Group Messaging</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'register' && (
            <label className="input-group">
              <span>Full Name</span>
              <div className="input-with-icon">
                <User size={16} />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Lucky Chauhan"
                  required
                />
              </div>
            </label>
          )}

          <label className="input-group">
            <span>Email Address</span>
            <div className="input-with-icon">
              <Mail size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="lucky@ksolves.com"
                required
              />
            </div>
          </label>

          <label className="input-group">
            <span>Password</span>
            <div className="input-with-icon">
              <Lock size={16} />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                minLength={6}
                required
              />
            </div>
          </label>

          {mode === 'register' && (
            <label className="input-group">
              <span>Bio (Optional)</span>
              <div className="input-with-icon">
                <Sparkles size={16} />
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Full-Stack Developer"
                />
              </div>
            </label>
          )}

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn-primary full-width" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In to KsolvesChat'
              : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

