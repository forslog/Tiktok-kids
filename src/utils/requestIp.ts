import type { Request } from 'express';

/**
 * Express computes req.ip using only the explicitly configured trust-proxy policy.
 * Never read X-Forwarded-For directly: clients can forge that header.
 */
export function resolveClientIp(req: Pick<Request, 'ip' | 'socket'>): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}
