import { useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';

/** Sends one anonymous "visit" ping per browser session so the admin can see visitors per month. Skips admins; sends nothing else. */
export default function VisitTracker() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading || user?.role === 'admin') return;
    try {
      if (sessionStorage.getItem('tm_visit')) return;
      sessionStorage.setItem('tm_visit', '1');
    } catch { /* storage blocked: still count once per page load */ }
    void api('/visit', { method: 'POST', body: {} }).catch(() => undefined);
  }, [loading, user?.role]);
  return null;
}
