import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [info, setInfo] = useState(null); // public company settings (name, tax %, logo)
  const [booting, setBooting] = useState(!!getToken());

  const loadInfo = useCallback(() => api.get('/settings/public').then(setInfo).catch(() => {}), []);

  useEffect(() => {
    loadInfo();
    if (!getToken()) {
      setBooting(false);
      return;
    }
    api.get('/auth/me').then((r) => { setUser(r.user); }).catch(() => setToken('')).finally(() => setBooting(false));
  }, [loadInfo]);

  const logout = useCallback(() => { setToken(''); setUser(null); setInfo(null); }, []);
  useEffect(() => {
    window.addEventListener('ts-unauthorized', logout);
    return () => window.removeEventListener('ts-unauthorized', logout);
  }, [logout]);

  const login = useCallback(async (identifier, password) => {
    const r = await api.post('/auth/login', { identifier, password });
    setToken(r.token); setUser(r.user); loadInfo();
    return r.user;
  }, [loadInfo]);

  const value = useMemo(() => ({
    user, info, booting, login, logout, reloadInfo: loadInfo,
    isAdmin: user?.role === 'admin',
    can: (perm) => !!user && (user.role === 'admin' || user.permissions.includes(perm)),
    replaceToken: (t) => setToken(t),
  }), [user, info, booting, login, logout, loadInfo]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
