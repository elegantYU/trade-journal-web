import { useEffect, useState } from 'react';
import {
  formatAuthError,
  signInWithGoogle,
  signOut,
  subscribeAuth,
  type AuthUser,
} from '@/services/auth';

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeAuth((next) => {
      setUser(next);
      setReady(true);
    });
  }, []);

  const login = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    setError(null);
    try {
      await signOut();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return { user, ready, busy, error, login, logout, clearError: () => setError(null) };
}
