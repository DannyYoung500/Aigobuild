import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  CollaborationEvent,
  ConnectorScopeType,
  PublicConnector,
  PublicCustomConnector,
} from '../types';

export interface PersistedConnectorMeta {
  id: string;
  workspaceId: string;
  kind: 'provider' | 'custom';
  provider: string;
  label: string;
  accountLabel?: string;
  scopeType: ConnectorScopeType;
  projectIds: string[];
  scopes: string[];
  hint: string;
  accountSummary: string;
  status: 'connected' | 'error' | 'expired' | 'disconnected';
  useInAiBuilder?: boolean;
  enabled?: boolean;
  tools?: string[];
  lastVerifiedAt: number | null;
  updatedAt: number;
}

/**
 * Mirrors strictly non-secret connector metadata into Firestore under the signed-in user.
 * Raw API keys, OAuth tokens, and encrypted payloads are NEVER written here.
 */
export async function syncConnectorMetadataToFirestore(
  uid: string,
  workspaceId: string,
  connectors: PublicConnector[],
  customConnectors: PublicCustomConnector[]
): Promise<void> {
  if (!uid || !workspaceId) return;
  const baseCol = collection(db, 'users', uid, 'connectorMetadata');

  const records: PersistedConnectorMeta[] = [
    ...connectors.map((c) => ({
      id: c.id,
      workspaceId,
      kind: 'provider' as const,
      provider: c.provider,
      label: c.label.slice(0, 120),
      accountLabel: (c.accountLabel || '').slice(0, 120),
      scopeType: c.scopeType ?? 'workspace',
      projectIds: (c.projectIds ?? []).slice(0, 50),
      scopes: (c.scopes ?? []).slice(0, 20),
      hint: (c.hint || '').slice(0, 40),
      accountSummary: String(
        c.accountInfo?.email || c.accountInfo?.login || c.accountInfo?.username || c.accountInfo?.projectRef || ''
      ).slice(0, 120),
      status: c.status,
      useInAiBuilder: Boolean(c.useInAiBuilder),
      lastVerifiedAt: c.lastVerifiedAt ?? null,
      updatedAt: c.updatedAt || Date.now(),
    })),
    ...customConnectors.map((cc) => ({
      id: cc.id,
      workspaceId,
      kind: 'custom' as const,
      provider: cc.kind,
      label: cc.name.slice(0, 120),
      scopeType: (cc.projectIds.length > 0 ? 'project' : 'workspace') as ConnectorScopeType,
      projectIds: (cc.projectIds ?? []).slice(0, 50),
      scopes: (cc.scopes ?? []).slice(0, 20),
      hint: (cc.hint || '').slice(0, 40),
      accountSummary: cc.endpoint.slice(0, 120),
      status: cc.status,
      enabled: Boolean(cc.enabled),
      tools: (cc.tools ?? []).slice(0, 30),
      lastVerifiedAt: cc.lastVerifiedAt ?? null,
      updatedAt: cc.updatedAt || Date.now(),
    })),
  ];

  await Promise.all(
    records.map((rec) =>
      setDoc(doc(baseCol, rec.id), rec, { merge: true }).catch(() => {
        // Non-blocking mirror sync
      })
    )
  );
}

export async function removeConnectorMetadataFromFirestore(uid: string, docId: string): Promise<void> {
  if (!uid || !docId) return;
  try {
    await deleteDoc(doc(db, 'users', uid, 'connectorMetadata', docId));
  } catch {
    // Non-blocking cleanup
  }
}

export async function loadConnectorMetadataFromFirestore(
  uid: string,
  workspaceId: string
): Promise<PersistedConnectorMeta[]> {
  if (!uid || !workspaceId) return [];
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'connectorMetadata'));
    const out: PersistedConnectorMeta[] = [];
    snap.forEach((d) => {
      const data = d.data() as PersistedConnectorMeta;
      if (data.workspaceId === workspaceId) out.push(data);
    });
    return out;
  } catch {
    return [];
  }
}

export async function syncActivityToFirestore(
  uid: string,
  events: CollaborationEvent[]
): Promise<void> {
  if (!uid || events.length === 0) return;
  const baseCol = collection(db, 'users', uid, 'connectorActivity');
  await Promise.all(
    events.slice(0, 20).map((evt) =>
      setDoc(
        doc(baseCol, evt.id),
        {
          id: evt.id,
          workspaceId: evt.workspaceId,
          actorUid: uid,
          actorEmail: (evt.actorEmail || '').slice(0, 160),
          action: evt.action.slice(0, 160),
          target: evt.target.slice(0, 200),
          createdAt: evt.createdAt || Date.now(),
        },
        { merge: false }
      ).catch(() => {
        // Ignore duplicate event writes
      })
    )
  );
}

export async function loadActivityFromFirestore(
  uid: string,
  workspaceId: string
): Promise<CollaborationEvent[]> {
  if (!uid || !workspaceId) return [];
  try {
    const q = query(
      collection(db, 'users', uid, 'connectorActivity'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    const out: CollaborationEvent[] = [];
    snap.forEach((d) => {
      const data = d.data() as CollaborationEvent;
      if (data.workspaceId === workspaceId) out.push(data);
    });
    return out;
  } catch {
    return [];
  }
}
