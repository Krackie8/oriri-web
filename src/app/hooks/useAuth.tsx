import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../utils/supabase/client';
import type { AuthError, Session, User } from '@supabase/supabase-js';


export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      setUser(session?.user ?? null);
      setSession(session ?? null);
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      setUser(session?.user ?? null);
      setSession(session ?? null);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // No signIn or signUp: Oriri has no passwords. Members sign in on /join (email link or Google), the team on /admin.

  const signOut = useCallback(async () => {
    try {
      console.log('[useAuth] Signing out...');

      // VIP trial data is intentionally preserved across sessions —
      // access control is enforced by checking isLoggedIn at runtime.
      const { error } = await supabase.auth.signOut();

      if (!error) {
        console.log('[useAuth] Successfully signed out - VIP trial data preserved');
      }

      return { error };
    } catch (err) {
      console.error('Sign out error:', err);
      return { error: err as AuthError };
    }
  }, []);

  return {
    user,
    session,
    loading,
    signOut,
    isLoggedIn: !!user,
  };
}
