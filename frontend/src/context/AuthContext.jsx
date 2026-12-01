import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { clearStoredSession, TOKEN_KEYS } from '../services/api';
import { authApi } from '../services/domainServices';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(TOKEN_KEYS.USER);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const persistAuthResponse = useCallback((authData) => {
    localStorage.setItem(TOKEN_KEYS.ACCESS, authData.accessToken);
    localStorage.setItem(TOKEN_KEYS.REFRESH, authData.refreshToken);
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(authData.user));
    setUser(authData.user);
    return authData.user;
  }, []);

  const login = useCallback(
    async (identifier, password, countryCode = '+91') => {
      const data = await authApi.login({ identifier, password, countryCode });
      return persistAuthResponse(data);
    },
    [persistAuthResponse]
  );

  const loginWithOtp = useCallback(
    async ({ countryCode = '+91', phone, otp }) => {
      const data = await authApi.loginWithOtp({ countryCode, phone, otp });
      return persistAuthResponse(data);
    },
    [persistAuthResponse]
  );

  const loginWithEmailOtp = useCallback(
    async ({ email, otp }) => {
      const data = await authApi.loginWithEmailOtp({ email, otp });
      return persistAuthResponse(data);
    },
    [persistAuthResponse]
  );

  const register = useCallback(
    async (payload) => {
      const data = await authApi.register(payload);
      return persistAuthResponse(data);
    },
    [persistAuthResponse]
  );

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(TOKEN_KEYS.REFRESH);
    clearStoredSession();
    setUser(null);
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Ignore network error on logout cleanup
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const me = await authApi.getMe();
    localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(me));
    setUser(me);
    return me;
  }, []);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEYS.ACCESS);
    if (!token) {
      setLoading(false);
      return;
    }
    authApi
      .getMe()
      .then((me) => {
        localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(me));
        setUser(me);
      })
      .catch(() => {
        clearStoredSession();
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('logitrack:session-expired', onExpired);
    return () => window.removeEventListener('logitrack:session-expired', onExpired);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        login,
        loginWithOtp,
        loginWithEmailOtp,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

