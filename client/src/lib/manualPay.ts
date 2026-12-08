// tm-manualpay
import { useEffect, useState } from 'react';
import { api } from '../api';

let cached: boolean | null = null;

/** True when the server is in manual (bank transfer) payment mode. */
export function useManualPay(): boolean {
  const [on, setOn] = useState<boolean>(cached ?? false);
  useEffect(() => {
    if (cached !== null) return undefined;
    let alive = true;
    api<{ on: boolean }>('/manual-pay/status').then((r) => { cached = r.on; if (alive) setOn(r.on); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return on;
}
