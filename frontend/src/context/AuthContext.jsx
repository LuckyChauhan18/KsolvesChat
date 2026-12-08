import { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../api/apiClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('ksolves_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      const savedToken = localStorage.getItem('ksolves_token');
      if (!savedToken) {
        setLoading(false);
        return;
      }

      try {
        const data = await apiRequest('/api/users/me');
        setUser(data.user);
        setToken(savedToken);
      } catch {
        localStorage.removeItem('ksolves_token');
        setUser(null);
        setToken(null);
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function login(email, password) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('ksolves_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function register(name, email, password, bio) {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, bio }),
    });
    localStorage.setItem('ksolves_token', data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if token already expired
    }
    localStorage.removeItem('ksolves_token');
    setToken(null);
    setUser(null);
  }

  async function updateProfile(updates) {
    const data = await apiRequest('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    setUser(data.user);
    return data.user;
  }

  return (
    <AuthContext.Provider
      value={{ user, token, loading, login, register, logout, updateProfile, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

