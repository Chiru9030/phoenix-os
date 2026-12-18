import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, ApiError } from './api';
import { supabase } from './supabase';
import type { BootstrapResponse } from './types';

interface AppSessionValue {
  session: Session | null;
  authReady: boolean;
  needsOnboarding: boolean;
  bootstrap: BootstrapResponse | null;
  bootstrapLoading: boolean;
  bootstrapError: string | null;
  refreshBootstrap: () => Promise<BootstrapResponse | null>;
  setBootstrap: React.Dispatch<React.SetStateAction<BootstrapResponse | null>>;
  signOut: () => Promise<void>;
}

const AppSessionContext = createContext<AppSessionValue | null>(null);

export function AppSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [bootstrap, setBootstrap] = useState<BootstrapResponse | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const fetchBootstrapForSession = useCallback(async (activeSession: Session | null) => {
    const reqId = ++requestIdRef.current;

    if (!activeSession) {
      setBootstrap(null);
      setNeedsOnboarding(false);
      setBootstrapError(null);
      setBootstrapLoading(false);
      return null;
    }

    setBootstrapLoading(true);
    setBootstrapError(null);
    try {
      const data = await api.getBootstrap();
      if (reqId !== requestIdRef.current) return null;
      setBootstrap(data);
      setNeedsOnboarding(false);
      return data;
    } catch (err) {
      if (reqId !== requestIdRef.current) return null;
      if (err instanceof ApiError && err.status === 409) {
        setBootstrap(null);
        setNeedsOnboarding(true);
        return null;
      }
      if (err instanceof ApiError && err.status === 401) {
        setBootstrap(null);
        setNeedsOnboarding(false);
        return null;
      }
      setBootstrapError(err instanceof Error ? err.message : 'Unable to sync with Phoenix OS.');
      return null;
    } finally {
      if (reqId === requestIdRef.current) {
        setBootstrapLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const current = data.session ?? null;
        setSession(current);
        setAuthReady(true);
        if (current) {
          void fetchBootstrapForSession(current);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setAuthReady(true);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setAuthReady(true);
      if (nextSession) {
        void fetchBootstrapForSession(nextSession);
      } else {
        setBootstrap(null);
        setNeedsOnboarding(false);
        setBootstrapError(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [fetchBootstrapForSession]);

  const refreshBootstrap = useCallback(async () => {
    return fetchBootstrapForSession(session);
  }, [fetchBootstrapForSession, session]);

  const signOut = useCallback(async () => {
    requestIdRef.current += 1;
    await supabase.auth.signOut();
    setSession(null);
    setBootstrap(null);
    setNeedsOnboarding(false);
    setBootstrapError(null);
  }, []);

  return (
    <AppSessionContext.Provider
      value={{
        session,
        authReady,
        needsOnboarding,
        bootstrap,
        bootstrapLoading,
        bootstrapError,
        refreshBootstrap,
        setBootstrap,
        signOut,
      }}>
      {children}
    </AppSessionContext.Provider>
  );
}

export function useAppSession(): AppSessionValue {
  const ctx = useContext(AppSessionContext);
  if (!ctx) {
    throw new Error('useAppSession must be used inside AppSessionProvider');
  }
  return ctx;
}
