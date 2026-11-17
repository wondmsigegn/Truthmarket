import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../api';
import { useAuth } from '../auth/AuthContext';

interface Favorites {
  ids: Set<string>;
  /** Saves or removes a listing. Returns false when the server refused (the heart then stays as it was). */
  toggle(id: string): Promise<boolean>;
}

const Ctx = createContext<Favorites>({ ids: new Set(), toggle: async () => false });

/** Saved listings of the signed-in user. Logged-out visitors get an empty, inert set (the heart sends them to log in). */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ids, setIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) { setIds(new Set()); return; }
    let live = true;
    api<{ ids: string[] }>('/favorites').then((r) => { if (live) setIds(new Set(r.ids)); }).catch(() => undefined);
    return () => { live = false; };
  }, [user]);

  const toggle = useCallback(async (id: string) => {
    const had = ids.has(id);
    // Optimistic: the heart flips at once and is put back if the server says no.
    setIds((cur) => { const n = new Set(cur); if (had) n.delete(id); else n.add(id); return n; });
    try {
      await api(`/favorites/${id}`, { method: had ? 'DELETE' : 'PUT', body: undefined });
      return true;
    } catch {
      setIds((cur) => { const n = new Set(cur); if (had) n.add(id); else n.delete(id); return n; });
      return false;
    }
  }, [ids]);

  const value = useMemo(() => ({ ids, toggle }), [ids, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useFavorites = () => useContext(Ctx);
