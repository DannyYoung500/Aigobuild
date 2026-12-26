import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedUser;
    }
  }
}

type UserObserver = (user: VerifiedUser) => void;
type SuspensionChecker = (uid: string) => boolean;

let onVerifiedUser: UserObserver | null = null;
let isUserSuspendedFn: SuspensionChecker | null = null;

export function registerAuthHooks(hooks: {
  onVerifiedUser?: UserObserver;
  isUserSuspended?: SuspensionChecker;
}): void {
  if (hooks.onVerifiedUser) onVerifiedUser = hooks.onVerifiedUser;
  if (hooks.isUserSuspended) isUserSuspendedFn = hooks.isUserSuspended;
}

let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  try {
    const cfgPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
    cachedProjectId = raw.projectId || process.env.FIREBASE_PROJECT_ID || '';
  } catch {
    cachedProjectId = process.env.FIREBASE_PROJECT_ID || '';
  }
  return cachedProjectId;
}

const CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase token signing certificates.');
  }
  const certs = (await res.json()) as Record<string, string>;
  const cc = res.headers.get('cache-control') ?? '';
  const match = cc.match(/max-age=(\d+)/i);
  const ttlSec = match ? Math.max(300, Math.min(Number(match[1]), 3600)) : 900;
  certCache = { certs, expiresAt: now + ttlSec * 1000 };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase project ID is not configured on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const header = JSON.parse(base64UrlDecode(parts[0]).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported authentication token algorithm.');
  }

  const certs = await getGoogleCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    // Force refresh once in case Google rotated keys
    certCache = null;
    const refreshed = await getGoogleCerts();
    if (!refreshed[header.kid]) {
      throw new Error('Authentication token signing key not recognized.');
    }
    return verifyWithPem(parts, refreshed[header.kid], projectId);
  }

  return verifyWithPem(parts, certPem, projectId);
}

function verifyWithPem(parts: string[], certPem: string, projectId: string): VerifiedUser {
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const signature = base64UrlDecode(parts[2]);
  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid authentication token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(parts[1]).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication token expired. Please sign in again.');
  }
  if (!payload.iat || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }
  if (!payload.sub || payload.sub.length > 128) {
    throw new Error('Token subject missing.');
  }

  const user: VerifiedUser = {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
    name:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : typeof payload.email === 'string'
        ? payload.email.split('@')[0]
        : 'Builder',
  };
  return user;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to access this feature.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }

  verifyFirebaseIdToken(token)
    .then((user) => {
      if (isUserSuspendedFn?.(user.uid)) {
        res.status(403).json({
          error: 'This account has been suspended by a platform administrator.',
        });
        return;
      }
      onVerifiedUser?.(user);
      req.authUser = user;
      next();
    })
    .catch((err) => {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid authentication token.',
      });
    });
}

export async function tryExtractAuth(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const user = await verifyFirebaseIdToken(token);
    if (isUserSuspendedFn?.(user.uid)) {
      return null;
    }
    onVerifiedUser?.(user);
    return user;
  } catch {
    return null;
  }
}
