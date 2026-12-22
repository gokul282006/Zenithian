import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const DeveloperContext = createContext(null);
const DEV_TOKEN_KEY = 'zenithian_dev_token';

export function DeveloperProvider({ children }) {
  const [devUser, setDevUser] = useState(null);
  const [devToken, setDevToken] = useState(() => {
    try {
      return sessionStorage.getItem(DEV_TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const verifySession = useCallback(async (tokenToCheck) => {
    if (!tokenToCheck) {
      setDevUser(null);
      setAccessDenied(false);
      setCheckingAuth(false);
      return;
    }

    try {
      const res = await fetch('/api/dev-auth', {
        method: 'GET',
        headers: { Authorization: `Bearer ${tokenToCheck}` },
        cache: 'no-store',
      });

      if (res.status === 503) {
        setAuthConfigured(false);
        setDevUser(null);
        return;
      }

      if (res.status === 403) {
        setAccessDenied(true);
        setDevUser(null);
        try {
          sessionStorage.removeItem(DEV_TOKEN_KEY);
        } catch {
          // ignore
        }
        setDevToken('');
        return;
      }

      const data = res.ok ? await res.json() : { authenticated: false };
      if (data?.authenticated && data?.user?.email && data.user.role === 'developer' && data.user.approved) {
        setDevUser(data.user);
        setAuthConfigured(true);
        setAccessDenied(false);
      } else {
        try {
          sessionStorage.removeItem(DEV_TOKEN_KEY);
        } catch {
          // ignore
        }
        setDevToken('');
        setDevUser(null);
      }
    } catch {
      setDevUser(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    const savedToken = (() => {
      try {
        return sessionStorage.getItem(DEV_TOKEN_KEY) || '';
      } catch {
        return '';
      }
    })();
    verifySession(savedToken);
  }, [verifySession]);

  const signInDeveloper = async (email, password) => {
    try {
      const res = await fetch('/api/dev-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(email || '').trim(), password }),
      });

      if (res.status === 503) {
        setAuthConfigured(false);
        return {
          success: false,
          error: 'Developer authentication is not configured on the server. Set DEV_EMAIL and DEV_PASSWORD environment variables.',
        };
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.token || data?.user?.role !== 'developer') {
        return {
          success: false,
          error: data?.error || data?.detail || 'Invalid developer credentials or unapproved account.',
        };
      }

      try {
        sessionStorage.setItem(DEV_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setAccessDenied(false);
      setDevToken(data.token);
      setDevUser(data.user);
      return { success: true, user: data.user };
    } catch {
      return {
        success: false,
        error: 'Unable to reach developer authentication service. Please try again.',
      };
    }
  };

  const acceptDeveloperSession = useCallback((token, user) => {
    if (!token || !user || user.role !== 'developer' || !user.approved) return false;
    try {
      sessionStorage.setItem(DEV_TOKEN_KEY, token);
    } catch {
      // ignore
    }
    setAccessDenied(false);
    setDevToken(token);
    setDevUser(user);
    return true;
  }, []);

  const signOutDeveloper = async () => {
    try {
      sessionStorage.removeItem(DEV_TOKEN_KEY);
    } catch {
      // ignore
    }
    setDevToken('');
    setDevUser(null);
    setAccessDenied(false);
  };

  return (
    <DeveloperContext.Provider
      value={{
        devUser,
        devToken,
        isDeveloper: Boolean(devUser && devUser.role === 'developer' && devUser.approved),
        checkingAuth,
        authConfigured,
        accessDenied,
        signInDeveloper,
        acceptDeveloperSession,
        signOutDeveloper,
      }}
    >
      {children}
    </DeveloperContext.Provider>
  );
}

export function useDeveloper() {
  const ctx = useContext(DeveloperContext);
  if (!ctx) {
    throw new Error('useDeveloper must be used within a DeveloperProvider');
  }
  return ctx;
}
