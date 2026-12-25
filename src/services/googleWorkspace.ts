import { GoogleAuthProvider, signInWithPopup, type User } from 'firebase/auth';
import { auth } from '../lib/firebase';
import type { PromptAttachment } from '../types';

export const WORKSPACE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
] as const;

export interface GoogleWorkspaceProfile {
  email: string;
  name: string;
  picture?: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  iconLink?: string;
  webViewLink?: string;
}

export interface GmailMessageSummary {
  id: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
}

// Strict in-memory token cache (never persisted to localStorage or sessionStorage)
let cachedToken: string | null = null;
let cachedProfile: GoogleWorkspaceProfile | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function subscribeGoogleWorkspace(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getGoogleWorkspaceToken(): string | null {
  return cachedToken;
}

export function getGoogleWorkspaceProfile(): GoogleWorkspaceProfile | null {
  return cachedProfile;
}

export function clearGoogleWorkspaceSession(): void {
  cachedToken = null;
  cachedProfile = null;
  notify();
}

export class GoogleWorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleWorkspaceAuthError';
    this.status = status;
  }
}

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
  profile: GoogleWorkspaceProfile;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_OAUTH_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google did not return an access token. Allow pop-ups and try again.');
  }

  cachedToken = credential.accessToken;
  let profile: GoogleWorkspaceProfile = {
    email: result.user.email ?? '',
    name: result.user.displayName ?? result.user.email ?? 'Google Account',
    picture: result.user.photoURL ?? undefined,
  };

  try {
    profile = await fetchGoogleUserInfo(cachedToken);
  } catch {
    // Keep Firebase Auth profile details if userinfo endpoint is slow
  }
  cachedProfile = profile;
  notify();

  return {
    user: result.user,
    accessToken: cachedToken,
    profile,
  };
}

async function googleFetch(url: string, token: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401 || res.status === 403) {
    if (res.status === 401) clearGoogleWorkspaceSession();
    throw new GoogleWorkspaceAuthError(
      res.status === 401
        ? 'Your Google connection expired. Reconnect with Google to continue.'
        : 'Google denied access to this resource. Reconnect and verify requested permissions.',
      res.status
    );
  }
  return res;
}

export async function fetchGoogleUserInfo(token: string): Promise<GoogleWorkspaceProfile> {
  const res = await googleFetch('https://www.googleapis.com/oauth2/v3/userinfo', token);
  if (!res.ok) throw new Error(`Google profile lookup failed (HTTP ${res.status}).`);
  const data = (await res.json()) as { email?: string; name?: string; picture?: string };
  return {
    email: data.email ?? '',
    name: data.name ?? data.email ?? 'Google Account',
    picture: data.picture && data.picture.startsWith('https://') ? data.picture : undefined,
  };
}

export async function listDriveFiles(
  token: string,
  queryText = '',
  mimeTypeFilter?: string
): Promise<DriveFileItem[]> {
  const clean = queryText.trim().replace(/'/g, "\\'");
  const qParts = ['trashed = false'];
  if (mimeTypeFilter) {
    qParts.push(`mimeType = '${mimeTypeFilter}'`);
  }
  if (clean) {
    qParts.push(`name contains '${clean}'`);
  }
  const params = new URLSearchParams({
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,iconLink,webViewLink)',
    q: qParts.join(' and '),
  });
  const res = await googleFetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, token);
  if (!res.ok) {
    throw new Error(`Could not list Google Drive files (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function readDriveFileAsAttachment(
  token: string,
  file: DriveFileItem
): Promise<PromptAttachment> {
  const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
  const isGoogleSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
  const isGoogleSlides = file.mimeType === 'application/vnd.google-apps.presentation';

  if (isGoogleDoc || isGoogleSheet || isGoogleSlides) {
    const exportMime = isGoogleSheet ? 'text/csv' : 'text/plain';
    const res = await googleFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
      token
    );
    if (!res.ok) throw new Error(`Could not export "${file.name}" (HTTP ${res.status}).`);
    const text = (await res.text()).slice(0, 60000);
    return {
      id: `drive_${file.id}`,
      name: `${file.name}.${isGoogleSheet ? 'csv' : 'txt'}`,
      mimeType: exportMime,
      size: text.length,
      kind: 'document',
      data: text,
    };
  }

  const res = await googleFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    token
  );
  if (!res.ok) throw new Error(`Could not download "${file.name}" (HTTP ${res.status}).`);

  if (file.mimeType.startsWith('image/')) {
    const buf = await res.arrayBuffer();
    if (buf.byteLength > 4 * 1024 * 1024) {
      throw new Error('Selected Drive image exceeds the 4 MB workspace limit.');
    }
    const base64 = arrayBufferToBase64(buf);
    return {
      id: `drive_${file.id}`,
      name: file.name,
      mimeType: file.mimeType,
      size: buf.byteLength,
      kind: 'image',
      data: base64,
      previewUrl: `data:${file.mimeType};base64,${base64}`,
    };
  }

  const text = (await res.text()).slice(0, 60000);
  return {
    id: `drive_${file.id}`,
    name: file.name,
    mimeType: file.mimeType || 'text/plain',
    size: text.length,
    kind: 'document',
    data: text,
  };
}

export async function listRecentGmailMessages(
  token: string,
  maxResults = 10
): Promise<GmailMessageSummary[]> {
  const listRes = await googleFetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
    token
  );
  if (!listRes.ok) {
    throw new Error(`Could not load Gmail messages (HTTP ${listRes.status}).`);
  }
  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages ?? []).map((m) => m.id).slice(0, maxResults);
  if (ids.length === 0) return [];

  const details = await Promise.all(
    ids.map(async (id): Promise<GmailMessageSummary | null> => {
      const msgRes = await googleFetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      );
      if (!msgRes.ok) return null;
      const msg = (await msgRes.json()) as {
        id: string;
        snippet?: string;
        payload?: { headers?: Array<{ name?: string; value?: string }> };
      };
      const hdr = (name: string) =>
        msg.payload?.headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
      return {
        id: msg.id,
        subject: hdr('Subject') || '(No subject)',
        from: hdr('From') || 'Unknown sender',
        date: hdr('Date') || '',
        snippet: msg.snippet ?? '',
      };
    })
  );

  return details.filter((m): m is GmailMessageSummary => m !== null);
}
