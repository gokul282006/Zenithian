import React, { createContext, useContext, useEffect, useState } from 'react';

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

  useEffect(() => {
    let mounted = true;
    const savedToken = (() => {
      try {
        return sessionStorage.getItem(DEV_TOKEN_KEY) || '';
      } catch {
        return '';
      }
    })();

    if (!savedToken) {
      setCheckingAuth(false);
      return;
    }

    fetch('/api/dev-auth', {
      method: 'GET',
      headers: { Authorization: `Bearer ${savedToken}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data) => {
        if (!mounted) return;
        if (data?.authenticated && data?.user?.email) {
          setDevUser(data.user);
        } else {
          try {
            sessionStorage.removeItem(DEV_TOKEN_KEY);
          } catch {
            // ignore
          }
          setDevToken('');
          setDevUser(null);
        }
      })
      .catch(() => {
        if (mounted) setDevUser(null);
      })
      .finally(() => {
        if (mounted) setCheckingAuth(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const signInDeveloper = async (email, password) => {
    try {
      const res = await fetch('/api/dev-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.token) {
        return {
          success: false,
          error: data?.error || 'Invalid developer email or password.',
        };
      }

      try {
        sessionStorage.setItem(DEV_TOKEN_KEY, data.token);
      } catch {
        // ignore
      }
      setDevToken(data.token);
      setDevUser(data.user);
      return { success: true, user: data.user };
    } catch {
      return {
        success: false,
        error: 'Unable to reach developer verification service. Please try again.',
      };
    }
  };

  const signOutDeveloper = async () => {
    try {
      sessionStorage.removeItem(DEV_TOKEN_KEY);
    } catch {
      // ignore
    }
    setDevToken('');
    setDevUser(null);
  };

  return (
    <DeveloperContext.Provider
      value={{
        devUser,
        devToken,
        isDeveloper: Boolean(devUser),
        checkingAuth,
        authConfigured: true,
        signInDeveloper,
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
