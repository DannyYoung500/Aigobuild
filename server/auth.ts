import type { NextFunction, Request, Response } from 'express';

export interface VerifiedUser {
  uid: string;
  email: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedUser;
    }
  }
}

function getSupabaseConfig(): { url: string; publishableKey: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();
  if (!url || !publishableKey) {
    throw new Error('Supabase URL and publishable key are not configured on the server.');
  }
  return { url, publishableKey };
}

/**
 * Validate access tokens against Supabase Auth itself. This avoids trusting
 * decoded JWT claims and ensures revoked/expired sessions are rejected.
 */
export async function verifySupabaseAccessToken(token: string): Promise<VerifiedUser> {
  if (!token || token.length > 10000) throw new Error('Malformed authentication token.');
  const { url, publishableKey } = getSupabaseConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error('Your session is invalid or expired. Please sign in again.');
      }
      throw new Error(`Supabase Auth verification failed (HTTP ${response.status}).`);
    }
    const user = (await response.json()) as {
      id?: string;
      email?: string;
      user_metadata?: { display_name?: string; full_name?: string; name?: string };
    };
    if (!user.id || user.id.length > 128) throw new Error('Supabase user identity is missing.');
    const email = typeof user.email === 'string' ? user.email : '';
    const metadata = user.user_metadata ?? {};
    const name = [metadata.display_name, metadata.full_name, metadata.name]
      .find((value) => typeof value === 'string' && value.trim())?.trim()
      || email.split('@')[0]
      || 'Builder';
    return { uid: user.id, email, name };
  } finally {
    clearTimeout(timeout);
  }
}

async function readBearerToken(req: Request): Promise<VerifiedUser> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw new Error('Authentication required. Please sign in to access this feature.');
  }
  const token = authHeader.slice(7).trim();
  if (!token) throw new Error('Empty authentication token.');
  return verifySupabaseAccessToken(token);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  void readBearerToken(req)
    .then((user) => {
      req.authUser = user;
      next();
    })
    .catch((error: unknown) => {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Invalid authentication token.',
      });
    });
}

export async function tryExtractAuth(req: Request): Promise<VerifiedUser | null> {
  try {
    return await readBearerToken(req);
  } catch {
    return null;
  }
}
