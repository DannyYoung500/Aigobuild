import type { NextFunction, Request, Response } from 'express';
import { verifySupabaseAccessToken, type VerifiedUser } from './auth.ts';
import {
  isUserSuspended,
  recordOwnerAuditLog,
  recordSecurityEvent,
  upsertKnownUser,
} from './store.ts';

/**
 * Exact platform owner allowlist.
 * Both spellings are intentionally preserved verbatim — do NOT alter.
 */
export const OWNER_ALLOWLIST: readonly string[] = Object.freeze([
  'dannyyoungofficial1@gmail.com',
  'dannyyoungofficail2@gmail.com',
]);

export function normalizeEmail(email: string | null | undefined): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isEmailInOwnerAllowlist(email: string | null | undefined): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  return OWNER_ALLOWLIST.includes(normalized);
}

export function isAuthorizedOwner(user: {
  email?: string | null;
  emailVerified?: boolean;
}): boolean {
  if (!user.emailVerified) return false;
  return isEmailInOwnerAllowlist(user.email);
}

export function canPerformDestructiveUserAction(input: {
  actorEmail: string;
  targetUid: string;
  targetEmail: string;
  actorUid: string;
}): { allowed: boolean; reason?: string } {
  if (isEmailInOwnerAllowlist(input.targetEmail)) {
    return {
      allowed: false,
      reason: 'Primary platform owner accounts are protected and cannot be suspended or deleted.',
    };
  }
  if (input.actorUid === input.targetUid) {
    return {
      allowed: false,
      reason: 'You cannot suspend or delete your own active account.',
    };
  }
  return { allowed: true };
}

function logDeniedOwnerAttempt(
  req: Request,
  user: Pick<VerifiedUser, 'uid' | 'email' | 'emailVerified'> | null,
  reason: string
): void {
  const type =
    user && isEmailInOwnerAllowlist(user.email) && !user.emailVerified
      ? 'unverified_owner_attempt'
      : 'owner_access_denied';

  recordSecurityEvent({
    type,
    severity: type === 'unverified_owner_attempt' ? 'critical' : 'warning',
    actorUid: user?.uid ?? 'anonymous',
    actorEmail: user?.email ?? 'unauthenticated',
    message: reason,
    route: req.originalUrl.split('?')[0].slice(0, 160),
  });

  recordOwnerAuditLog({
    actorUid: user?.uid ?? 'anonymous',
    actorEmail: user?.email ?? 'unauthenticated',
    action: 'owner_route_denied',
    resourceType: 'owner_access',
    resourceId: req.originalUrl.split('?')[0].slice(0, 120),
    details: reason,
    outcome: 'denied',
  });
}

export function requireOwner(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logDeniedOwnerAttempt(req, null, 'Missing Bearer authentication token on privileged owner route.');
    res.status(401).json({
      error: 'Authentication required. Owner sign-in is required to access this resource.',
    });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    logDeniedOwnerAttempt(req, null, 'Empty authentication token on privileged owner route.');
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  verifySupabaseAccessToken(token)
    .then((user) => {
      upsertKnownUser({
        uid: user.uid,
        email: user.email,
        displayName: user.name,
        emailVerified: user.emailVerified,
      });

      if (isUserSuspended(user.uid) && !isEmailInOwnerAllowlist(user.email)) {
        logDeniedOwnerAttempt(req, user, 'Suspended account attempted to access owner route.');
        res.status(403).json({ error: 'This account has been suspended.' });
        return;
      }

      if (!isEmailInOwnerAllowlist(user.email)) {
        logDeniedOwnerAttempt(
          req,
          user,
          `Unauthorized account (${user.email || user.uid}) attempted to access owner control centre.`
        );
        res.status(403).json({
          error: 'Access denied. This account does not have platform owner privileges.',
        });
        return;
      }

      if (!user.emailVerified) {
        logDeniedOwnerAttempt(
          req,
          user,
          `Unverified email claim for allowlisted owner email (${user.email}) rejected.`
        );
        res.status(403).json({
          error: 'Email verification is required before accessing the owner control centre.',
        });
        return;
      }

      req.authUser = user;
      next();
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : 'Invalid authentication token.';
      logDeniedOwnerAttempt(req, null, `Invalid token presented to owner route: ${msg}`);
      res.status(401).json({ error: msg });
    });
}
