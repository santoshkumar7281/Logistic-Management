import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const TOKEN_KEYS = {
  ACCESS: 'logitrack_access_token',
  REFRESH: 'logitrack_refresh_token',
  USER: 'logitrack_user',
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function isJwtExpired(token, skewSeconds = 30) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + skewSeconds * 1000;
  } catch {
    return false;
  }
}

let isRefreshing = false;
let pendingQueue = [];

function flushQueue(error, newAccessToken = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(newAccessToken);
    }
  });
  pendingQueue = [];
}

async function refreshSessionToken() {
  const refreshToken = localStorage.getItem(TOKEN_KEYS.REFRESH);
  if (!refreshToken) {
    clearStoredSession();
    window.dispatchEvent(new CustomEvent('logitrack:session-expired'));
    throw new Error('No refresh token available');
  }

  if (isRefreshing) {
    return new Promise((resolve, reject) => {
      pendingQueue.push({ resolve, reject });
    });
  }

  isRefreshing = true;
  try {
    const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
    const { accessToken, refreshToken: rotatedRefresh, user } = res.data;
    localStorage.setItem(TOKEN_KEYS.ACCESS, accessToken);
    localStorage.setItem(TOKEN_KEYS.REFRESH, rotatedRefresh);
    if (user) {
      localStorage.setItem(TOKEN_KEYS.USER, JSON.stringify(user));
    }
    flushQueue(null, accessToken);
    return accessToken;
  } catch (refreshErr) {
    flushQueue(refreshErr, null);
    clearStoredSession();
    window.dispatchEvent(new CustomEvent('logitrack:session-expired'));
    throw refreshErr;
  } finally {
    isRefreshing = false;
  }
}

api.interceptors.request.use(async (config) => {
  const url = config?.url || '';
  const isAuthBypass =
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh') ||
    url.includes('/auth/forgot-password') ||
    url.includes('/auth/reset-password') ||
    url.includes('/auth/email-otp') ||
    url.includes('/auth/otp');

  let token = localStorage.getItem(TOKEN_KEYS.ACCESS);
  if (token && !isAuthBypass && isJwtExpired(token)) {
    const hasRefresh = Boolean(localStorage.getItem(TOKEN_KEYS.REFRESH));
    if (hasRefresh) {
      try {
        token = await refreshSessionToken();
      } catch {
        token = null;
      }
    } else {
      clearStoredSession();
      window.dispatchEvent(new CustomEvent('logitrack:session-expired'));
      token = null;
    }
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const url = originalRequest?.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password') ||
      url.includes('/auth/email-otp') ||
      url.includes('/auth/otp');

    if (status === 401 && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        const newAccessToken = await refreshSessionToken();
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        return Promise.reject(refreshErr);
      }
    }

    // Automatic single retry for cloud container cold-start gateway errors (502/503/504)
    const isTransientGatewayError = status === 502 || status === 503 || status === 504;
    if (isTransientGatewayError && originalRequest && !originalRequest._coldStartRetry) {
      originalRequest._coldStartRetry = true;
      await new Promise((resolve) => setTimeout(resolve, 1800));
      return api(originalRequest);
    }

    return Promise.reject(error);
  }
);

let backendWarmedUp = false;
export function warmUpBackend() {
  if (backendWarmedUp || import.meta.env.MODE === 'test' || typeof fetch !== 'function') {
    return;
  }
  backendWarmedUp = true;
  fetch(`${API_BASE_URL}/tracking/LT100312`, { method: 'GET', credentials: 'omit' }).catch(() => {});
}

export function clearStoredSession() {
  localStorage.removeItem(TOKEN_KEYS.ACCESS);
  localStorage.removeItem(TOKEN_KEYS.REFRESH);
  localStorage.removeItem(TOKEN_KEYS.USER);
}

export default api;

