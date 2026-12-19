import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('taskflow_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('taskflow_token')));

  const fetchCurrentUser = useCallback(async () => {
    const activeToken = localStorage.getItem('taskflow_token');
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return null;
    }

    setLoading(true);
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
      return data;
    } catch {
      localStorage.removeItem('taskflow_token');
      setToken(null);
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    } else {
      setLoading(false);
    }
  }, [token, fetchCurrentUser]);

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    if (data?.access_token) {
      localStorage.setItem('taskflow_token', data.access_token);
      setToken(data.access_token);
      if (data.user) {
        setUser(data.user);
      } else {
        await fetchCurrentUser();
      }
    }
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    return data;
  };

  const updateProfile = async (payload) => {
    if (!user?.id) throw new Error('No authenticated user');
    const { data } = await api.put(`/users/${user.id}`, payload);
    setUser(data);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('taskflow_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        updateProfile,
        logout,
        refreshUser: fetchCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
