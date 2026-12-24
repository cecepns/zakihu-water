import { createContext, useContext, useState, useEffect } from 'react';
import { request } from '@/utils/request';
import { API_ENDPOINTS } from '@/utils/endpoints';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('zw_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('zw_token');
    if (token && !user) {
      setLoading(true);
      request
        .get(API_ENDPOINTS.AUTH.PROFILE)
        .then((res) => {
          if (res.data) {
            setUser(res.data);
            localStorage.setItem('zw_user', JSON.stringify(res.data));
          }
        })
        .catch(() => {
          localStorage.removeItem('zw_token');
          localStorage.removeItem('zw_user');
          setUser(null);
        })
        .finally(() => setLoading(false));
    }
  }, [user]);

  const login = async (username, password) => {
    const res = await request.post(API_ENDPOINTS.AUTH.LOGIN, { username, password });
    localStorage.setItem('zw_token', res.data.token);
    localStorage.setItem('zw_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('zw_token');
    localStorage.removeItem('zw_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, isOwner: user?.role === 'owner' }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
