import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';
import { formatETB } from '../lib/format';
import type { Wallet } from '../types';

/** The "available ETB" chip in the header. It shows the seller's own withdrawable balance, read from the server; nothing is computed here. */
export default function BalancePill() {
  const { user } = useAuth();
  const [amount, setAmount] = useState<number | null>(null);

  useEffect(() => {
    if (!user || user.role === 'admin') return;
    let live = true;
    const load = () => api<{ wallet: Wallet }>('/wallet').then((r) => live && setAmount(r.wallet.availableETB)).catch(() => undefined);
    load();
    const id = setInterval(load, 60000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [user]);

  if (!user || user.role === 'admin') return null;
  return (
    <Link
      to="/wallet"
      aria-label="Available balance"
      className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--gold)]/50 bg-[var(--gold-soft)] px-3 text-sm font-bold tabular-nums text-[var(--gold-text)]"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></svg>
      {formatETB(amount ?? 0)}
    </Link>
  );
}
