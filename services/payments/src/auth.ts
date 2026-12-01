import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { config } from './config.js';
import { HttpError } from './errors.js';

export function internalAuth(req: Request): void {
  const supplied = req.header('X-Service-Key') ?? '';
  const left = Buffer.from(supplied); const right = Buffer.from(config.internalKey);
  if (left.length !== right.length || !timingSafeEqual(left, right)) throw new HttpError(401, 'Invalid service key');
}

export async function userAuth(req: Request): Promise<{ userId: string; token: string }> {
  const match = /^Bearer (\S+)$/i.exec(req.header('authorization') ?? '');
  if (!match) throw new HttpError(401, 'Bearer token required');
  let response: globalThis.Response;
  try {
    response = await fetch(`${config.users}/users/authenticate`, {
      method: 'POST', headers: { Authorization: `Bearer ${match[1]}` }, signal: AbortSignal.timeout(5000),
    });
  } catch { throw new HttpError(503, 'Users service unavailable'); }
  if (!response.ok) throw new HttpError(response.status === 401 || response.status === 403 ? 401 : 502, 'Authentication failed');
  const result = await response.json() as { authenticated: boolean; user_id: string; role: string };
  if (!result.authenticated || !result.user_id) throw new HttpError(401, 'Authentication failed');
  if (result.role !== 'user' && result.role !== 'station') throw new HttpError(403, 'Unsupported payer role');
  return { userId: result.user_id, token: match[1] };
}

