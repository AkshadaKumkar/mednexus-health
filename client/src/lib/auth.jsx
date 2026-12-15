import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';

const AuthCtx = createContext(null);

export const HOME = { patient: '/patient/card', doctor: '/doctor', hospital_admin: '/hospital', lab: '/lab', super_admin: '/admin' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const refresh = useCallback(async () => {
    if (!getToken()) return setUser(null);
    try {
      setUser(await api.get('/auth/me'));
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onLogout = () => setUser(null);
    window.addEventListener('mnx:logout', onLogout);
    return () => window.removeEventListener('mnx:logout', onLogout);
  }, [refresh]);

  const login = async (email, password) => {
    const { token } = await api.post('/auth/login', { email, password });
    setToken(token);
    const me = await api.get('/auth/me');
    setUser(me);
    return me;
  };

  const loginOtp = async (phone, code) => {
    const { token } = await api.post('/auth/login/otp', { phone, code });
    setToken(token);
    const me = await api.get('/auth/me');
    setUser(me);
    return me;
  };

  const loginWithToken = async (token) => {
    setToken(token);
    const me = await api.get('/auth/me');
    setUser(me);
    return me;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
  };

  return <AuthCtx.Provider value={{ user, loading, login, loginOtp, loginWithToken, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
