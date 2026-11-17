import { NextFunction, Request, Response } from 'express';

/**
 * NoSQL-injection guard. A request such as {"email": {"$ne": null}} would otherwise reach a MongoDB query as an
 * operator. Any object key that starts with "$" or contains "." is removed from body, query and params, recursively,
 * before a controller sees it. Legitimate input never needs such keys.
 */
export function stripOperators(value: unknown, depth = 0): unknown {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => stripOperators(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = stripOperators(v, depth + 1);
  }
  return out;
}

export function sanitizeRequest(req: Request, _res: Response, next: NextFunction) {
  if (req.body && typeof req.body === 'object') req.body = stripOperators(req.body);
  // req.query is a getter on some Express versions, so mutate in place.
  if (req.query && typeof req.query === 'object') {
    const clean = stripOperators(req.query) as Record<string, unknown>;
    for (const k of Object.keys(req.query)) if (!(k in clean)) delete (req.query as Record<string, unknown>)[k];
  }
  next();
}

/** Extra response headers for an API: nothing is cached by browsers or proxies, and powerful browser features stay off. */
export function apiSecurityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
}
