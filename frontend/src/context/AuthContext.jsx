import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const AuthContext = createContext(null);
const USER_TOKEN_KEY = 'zenithian_user_token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(USER_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let mounted = true;
    const saved = (() => {
      try {
        return localStorage.getItem(USER_TOKEN_KEY) || '';
      } catch {
        return '';
      }
    })();

    if (!saved) {
      setCheckingAuth(false);
      return;
    }

    fetch('/api/auth', {
      method: 'GET',
      headers: { Authorization: `Bearer ${saved}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data) => {
        if (!mounted) return;
        if (data?.authenticated && data?.user?.email && data.user.role === 'user') {
          setUser(data.user);
        } else {
          try {
            localStorage.removeItem(USER_TOKEN_KEY);
          } catch {
            // ignore
          }
          setToken('');
          setUser(null);
        }
      })
      .catch(() => {
        if (mounted) {
          setUser(null);
        }
      })
      .finally(() => {
        if (mounted) setCheckingAuth(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = useCallback(async (email, password) => {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          email: String(email || '').trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.token) {
        return {
          success: false,
          error: data?.error || data?.detail || 'Invalid email or password.',
        };
      }
      // Keep developer tokens strictly isolated from normal user localStorage
      if (data?.user?.role === 'developer' && data?.user?.approved) {
        return {
          success: true,
          token: data.token,
          user: data.user,
          redirect: data.redirect || '/developer/dashboard',
        };
      }
      try {
        localStorage.setItem(USER_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setUser(data.user);
      return { success: true, user: data.user, redirect: '/dashboard' };
    } catch {
      return {
        success: false,
        error: 'Unable to reach authentication service. Please try again.',
      };
    }
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register',
          name: String(name || '').trim(),
          email: String(email || '').trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.token) {
        return {
          success: false,
          error: data?.error || data?.detail || 'Could not create your account. Please try again.',
        };
      }
      try {
        localStorage.setItem(USER_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setUser(data.user);
      return { success: true, user: data.user };
    } catch {
      return {
        success: false,
        error: 'Unable to reach registration service. Please try again.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      }).catch(() => {});
      localStorage.removeItem(USER_TOKEN_KEY);
    } catch {
      // ignore
    }
    setToken('');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && user.role === 'user'),
        checkingAuth,
        login,
        register,
        logout,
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
