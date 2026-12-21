import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../services/supabase';

const DeveloperContext = createContext(null);

const ALLOWED_DEV_EMAIL = (import.meta.env.VITE_DEV_EMAIL || '').trim().toLowerCase();

function isAllowedEmail(email) {
  if (!email) return false;
  if (!ALLOWED_DEV_EMAIL) return true;
  return email.toLowerCase() === ALLOWED_DEV_EMAIL;
}

export function DeveloperProvider({ children }) {
  const [devUser, setDevUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured() || !supabase) {
      setCheckingAuth(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const user = data?.session?.user || null;
        setDevUser(user && isAllowedEmail(user.email) ? user : null);
      })
      .finally(() => {
        if (mounted) setCheckingAuth(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user || null;
      setDevUser(user && isAllowedEmail(user.email) ? user : null);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const signInDeveloper = async (email, password) => {
    if (!isSupabaseConfigured() || !supabase) {
      return {
        success: false,
        error: 'Developer authentication is not configured for this environment.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      return { success: false, error: error.message || 'Invalid developer credentials.' };
    }

    const user = data?.user || null;
    if (!user || !isAllowedEmail(user.email)) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: 'This account is not authorized for developer diagnostics.',
      };
    }

    setDevUser(user);
    return { success: true, user };
  };

  const signOutDeveloper = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setDevUser(null);
  };

  return (
    <DeveloperContext.Provider
      value={{
        devUser,
        isDeveloper: Boolean(devUser),
        checkingAuth,
        authConfigured: isSupabaseConfigured(),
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
