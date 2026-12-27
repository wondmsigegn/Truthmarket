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
    void api('/visit', { method: 'POST', body: { returning: tmReturning() } }).catch(() => undefined);
  }, [loading, user?.role]);
  return null;
}

// tm-returning: one yes/no flag kept in this browser (no id, no personal data).
// It only tells the server "this browser has visited before", never who it is.
function tmReturning(): boolean {
  try {
    const seen = localStorage.getItem('tm_seen') === '1';
    localStorage.setItem('tm_seen', '1');
    return seen;
  } catch {
    return false;
  }
}
