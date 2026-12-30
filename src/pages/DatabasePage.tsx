import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Table2,
  Trash2,
  Pencil,
  X,
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AuthGatePanel } from '../components/AuthGatePanel';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { RichSelect } from '../components/RichSelect';
import databasePhoto from '../assets/images/docs_database_schema_1798542810952.jpg';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../services/apiClient';

type DbTab = 'rows' | 'schema' | 'create' | 'rls';

interface SchemaColumn {
  name: string;
  type: string;
  required: boolean;
  primaryKey: boolean;
  hasDefault: boolean;
}

interface SchemaRelationship {
  column: string;
  references: string;
}

interface SchemaTable {
  name: string;
  columns: SchemaColumn[];
  relationships: SchemaRelationship[];
}

interface SchemaResponse {
  provider: string;
  projectRef: string;
  ddlEnabled: boolean;
  tables: SchemaTable[];
  allowedTypes: string[];
}

interface RowsResponse {
  rows: Array<Record<string, unknown>>;
  total: number;
  limit: number;
  offset: number;
}

interface ColumnDraft {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  unique: boolean;
  defaultNow: boolean;
  defaultUuid: boolean;
  referencesTable: string;
  referencesColumn: string;
}

const DEFAULT_ALLOWED_TYPES = [
  'text',
  'integer',
  'bigint',
  'numeric',
  'boolean',
  'uuid',
  'timestamptz',
  'date',
  'jsonb',
];

function formatCellValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return '—';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function emptyColumnDraft(): ColumnDraft {
  return {
    name: '',
    type: 'text',
    nullable: true,
    primaryKey: false,
    unique: false,
    defaultNow: false,
    defaultUuid: false,
    referencesTable: '',
    referencesColumn: '',
  };
}

export function DatabasePage() {
  const { user, activeWorkspaceId, activeWorkspace, navigate } = useApp();
  const [tab, setTab] = useState<DbTab>('rows');
  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string>('');

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [totalRows, setTotalRows] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 25;
  const [rowsLoading, setRowsLoading] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<'insert' | 'edit' | null>(null);
  const [jsonDraft, setJsonDraft] = useState('{\n  \n}');
  const [editingPkValue, setEditingPkValue] = useState<string | null>(null);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationSuccess, setMutationSuccess] = useState<string | null>(null);

  // Create Table state
  const [newTableName, setNewTableName] = useState('');
  const [columns, setColumns] = useState<ColumnDraft[]>([
    {
      name: 'id',
      type: 'uuid',
      nullable: false,
      primaryKey: true,
      unique: false,
      defaultNow: false,
      defaultUuid: true,
      referencesTable: '',
      referencesColumn: '',
    },
    {
      name: 'created_at',
      type: 'timestamptz',
      nullable: false,
      primaryKey: false,
      unique: false,
      defaultNow: true,
      defaultUuid: false,
      referencesTable: '',
      referencesColumn: '',
    },
  ]);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSql, setCreateSql] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // RLS guide state
  const [rlsSql, setRlsSql] = useState('');
  const [rlsLoading, setRlsLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadSchema = useCallback(async () => {
    if (!user || !activeWorkspaceId) return;
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const data = await apiRequest<SchemaResponse>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/schema`
      );
      setSchema(data);
      setSelectedTable((prev) => {
        if (prev && data.tables.some((t) => t.name === prev)) return prev;
        return data.tables[0]?.name ?? '';
      });
    } catch (err) {
      setSchema(null);
      setSchemaError(err instanceof Error ? err.message : 'Could not load database schema.');
    } finally {
      setSchemaLoading(false);
    }
  }, [user, activeWorkspaceId]);

  useEffect(() => {
    void loadSchema();
  }, [loadSchema]);

  const activeTableMeta = useMemo(
    () => schema?.tables.find((t) => t.name === selectedTable) ?? null,
    [schema, selectedTable]
  );

  const primaryKeyCol = useMemo(() => {
    if (!activeTableMeta) return null;
    return (
      activeTableMeta.columns.find((c) => c.primaryKey)?.name ??
      activeTableMeta.columns.find((c) => c.name === 'id')?.name ??
      null
    );
  }, [activeTableMeta]);

  const loadRows = useCallback(async () => {
    if (!user || !activeWorkspaceId || !selectedTable) {
      setRows([]);
      setTotalRows(0);
      return;
    }
    setRowsLoading(true);
    setRowsError(null);
    try {
      const data = await apiRequest<RowsResponse>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/tables/${encodeURIComponent(
          selectedTable
        )}/rows?limit=${limit}&offset=${offset}`
      );
      setRows(data.rows);
      setTotalRows(data.total);
    } catch (err) {
      setRows([]);
      setRowsError(err instanceof Error ? err.message : 'Could not load rows.');
    } finally {
      setRowsLoading(false);
    }
  }, [user, activeWorkspaceId, selectedTable, offset]);

  useEffect(() => {
    if (schema && selectedTable) {
      void loadRows();
    }
  }, [schema, selectedTable, offset, loadRows]);

  const loadRlsGuide = useCallback(
    async (tableName: string) => {
      if (!user || !activeWorkspaceId) return;
      setRlsLoading(true);
      try {
        const qs = new URLSearchParams({ table: tableName || 'items' });
        const data = await apiRequest<{ sql: string }>(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/rls-guide?${qs.toString()}`
        );
        setRlsSql(data.sql);
      } catch {
        setRlsSql('');
      } finally {
        setRlsLoading(false);
      }
    },
    [user, activeWorkspaceId]
  );

  useEffect(() => {
    if (tab === 'rls' && user && activeWorkspaceId) {
      void loadRlsGuide(selectedTable || 'items');
    }
  }, [tab, selectedTable, user, activeWorkspaceId, loadRlsGuide]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const openInsertModal = () => {
    const starter: Record<string, unknown> = {};
    for (const col of activeTableMeta?.columns ?? []) {
      if (col.hasDefault || col.primaryKey) continue;
      starter[col.name] = col.type.includes('bool') ? false : col.type.includes('int') ? 0 : '';
    }
    setJsonDraft(JSON.stringify(starter, null, 2));
    setEditingPkValue(null);
    setMutationError(null);
    setModalMode('insert');
  };

  const openEditModal = (row: Record<string, unknown>) => {
    if (!primaryKeyCol) {
      setRowsError('This table has no detected primary key column, so inline row editing is disabled.');
      return;
    }
    const pkVal = row[primaryKeyCol];
    if (pkVal === undefined || pkVal === null) {
      setRowsError(`Selected row is missing value for "${primaryKeyCol}".`);
      return;
    }
    const copy = { ...row };
    delete copy[primaryKeyCol];
    setEditingPkValue(String(pkVal));
    setJsonDraft(JSON.stringify(copy, null, 2));
    setMutationError(null);
    setModalMode('edit');
  };

  const handleSubmitRow = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId || !selectedTable) return;
    setMutationError(null);
    setMutationSuccess(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonDraft);
    } catch {
      setMutationError('Provide a valid JSON object.');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setMutationError('Row payload must be a JSON object.');
      return;
    }

    setMutationBusy(true);
    try {
      if (modalMode === 'insert') {
        await apiRequest(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/tables/${encodeURIComponent(
            selectedTable
          )}/rows`,
          { method: 'POST', body: { record: parsed } }
        );
        setMutationSuccess(`Inserted row into "${selectedTable}".`);
      } else if (modalMode === 'edit' && primaryKeyCol && editingPkValue !== null) {
        await apiRequest(
          `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/tables/${encodeURIComponent(
            selectedTable
          )}/rows`,
          {
            method: 'PATCH',
            body: { pkColumn: primaryKeyCol, pkValue: editingPkValue, updates: parsed },
          }
        );
        setMutationSuccess(`Updated row ${primaryKeyCol}=${editingPkValue}.`);
      }
      setModalMode(null);
      await loadRows();
    } catch (err) {
      setMutationError(err instanceof Error ? err.message : 'Row operation failed.');
    } finally {
      setMutationBusy(false);
    }
  };

  const handleDeleteRow = async (row: Record<string, unknown>) => {
    if (!activeWorkspaceId || !selectedTable || !primaryKeyCol) return;
    const pkVal = row[primaryKeyCol];
    if (pkVal === undefined || pkVal === null) return;
    setRowsError(null);
    setMutationSuccess(null);
    try {
      const qs = new URLSearchParams({ pkColumn: primaryKeyCol, pkValue: String(pkVal) });
      await apiRequest(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/tables/${encodeURIComponent(
          selectedTable
        )}/rows?${qs.toString()}`,
        { method: 'DELETE' }
      );
      setMutationSuccess(`Deleted row ${primaryKeyCol}=${String(pkVal)}.`);
      await loadRows();
    } catch (err) {
      setRowsError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateTable = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeWorkspaceId) return;
    setCreateError(null);
    setCreateSql(null);
    setCreateSuccess(null);
    setCreateBusy(true);
    try {
      const payload = {
        tableName: newTableName.trim(),
        columns: columns.map((c) => ({
          name: c.name.trim(),
          type: c.type,
          nullable: c.nullable,
          primaryKey: c.primaryKey,
          unique: c.unique,
          defaultNow: c.defaultNow,
          defaultUuid: c.defaultUuid,
          ...(c.referencesTable.trim() && c.referencesColumn.trim()
            ? {
                referencesTable: c.referencesTable.trim(),
                referencesColumn: c.referencesColumn.trim(),
              }
            : {}),
        })),
      };
      const res = await apiRequest<{ ok: boolean; tableName: string; sql: string }>(
        `/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/database/tables`,
        { method: 'POST', body: payload }
      );
      setCreateSql(res.sql);
      setCreateSuccess(`Created table "${res.tableName}" with Row Level Security enabled.`);
      setNewTableName('');
      await loadSchema();
    } catch (err) {
      const e2 = err as Error & { payload?: { sql?: string } };
      setCreateError(e2.message || 'Could not create table.');
      if (e2.payload?.sql) {
        setCreateSql(e2.payload.sql);
      }
    } finally {
      setCreateBusy(false);
    }
  };

  const allowedTypes = schema?.allowedTypes?.length ? schema.allowedTypes : DEFAULT_ALLOWED_TYPES;
  const visibleColumns = useMemo(() => {
    if (activeTableMeta?.columns.length) return activeTableMeta.columns.map((c) => c.name);
    if (rows.length > 0) return Object.keys(rows[0]);
    return [];
  }, [activeTableMeta, rows]);

  const notConnected = Boolean(
    schemaError && /not connected/i.test(schemaError)
  );

  return (
    <AppShell
      title="Database Manager"
      subtitle="Connect Supabase to inspect schemas, manage tables, edit records, and configure Row Level Security."
      actions={
        user && (
          <button
            type="button"
            onClick={() => void loadSchema()}
            disabled={schemaLoading}
            className="h-9 px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${schemaLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )
      }
    >
      <div className="mb-6">
        <PageMediaBanner
          compact
          eyebrow="Data Layer"
          title="Live databases, schemas & RLS"
          description="Connect Supabase or PostgreSQL to inspect tables, edit rows safely, create validated schemas, and enforce Row Level Security."
          imageSrc={databasePhoto}
          imageAlt="Stacked smoked glass slabs representing structured database schemas"
          logos={['supabase', 'postgresql', 'firebase', 'nodejs']}
        />
      </div>
      {!user ? (
        <AuthGatePanel
          title="Sign in to manage workspace databases"
          description="Database connections are encrypted server-side and scoped strictly to your workspace membership role."
        />
      ) : (
        <div className="space-y-6">
          {/* Status bar */}
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex items-center -space-x-2 shrink-0">
                <ProviderLogo providerId="supabase" size={40} />
                <ProviderLogo providerId="postgresql" size={40} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold">Supabase (PostgreSQL)</span>
                  {schema ? (
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800">
                      Connected · {schema.projectRef}
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                      {schemaLoading ? 'Checking…' : 'Not connected'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  {schema
                    ? `${schema.tables.length} public table${schema.tables.length === 1 ? '' : 's'} · DDL table creation ${
                        schema.ddlEnabled ? 'enabled' : 'SQL-only (add Management Token for live execution)'
                      } · Workspace: ${activeWorkspace?.name ?? 'Personal'}`
                    : 'Extensible provider layer. Supabase PostgreSQL is the primary connected provider.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/integrations')}
              className="h-9 px-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0 self-start sm:self-center"
            >
              {schema ? 'Manage connection' : 'Connect Supabase'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {notConnected ? (
            <div className="space-y-4">
              <div className="border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-[#111113] rounded-2xl p-8 sm:p-10 text-center space-y-4">
                <div className="w-11 h-11 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-center mx-auto">
                  <ProviderLogo providerId="supabase" size={24} bare />
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h2 className="font-display text-base font-semibold">No database connected yet</h2>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Connect your Supabase project URL and API key in the Integration Directory to inspect live tables, browse and edit rows, create schemas, and generate RLS policies.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/integrations')}
                    className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 transition-opacity inline-flex items-center gap-1.5"
                  >
                    Open Integration Directory
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/deployments')}
                    className="h-10 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors inline-flex items-center gap-1.5"
                  >
                    View Launch Checklist
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 font-mono pt-2">
                  Credentials are verified against Supabase before saving and encrypted at rest.
                </p>
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="space-y-0.5">
                    <h3 className="text-sm font-semibold">Supabase launch readiness</h3>
                    <p className="text-xs text-zinc-500">
                      Follow these four steps when you are ready to switch from temporary storage to Supabase PostgreSQL.
                    </p>
                  </div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-zinc-500">
                    0 / 4 completed
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      step: '01',
                      title: 'Connect URL & key',
                      desc: 'Add your Supabase Project URL and anon key in Integrations.',
                    },
                    {
                      step: '02',
                      title: 'Inspect & build schema',
                      desc: 'Review existing tables or generate RLS-enabled DDL SQL.',
                    },
                    {
                      step: '03',
                      title: 'Enable Row Level Security',
                      desc: 'Restrict every public table so users only access their own rows.',
                    },
                    {
                      step: '04',
                      title: 'Sync Deploy env vars',
                      desc: 'Match environment keys and region inside Deployments before launch.',
                    },
                  ].map((s) => (
                    <div
                      key={s.step}
                      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0d0d10] p-4 space-y-1.5"
                    >
                      <span className="font-mono text-[10px] text-zinc-500">{s.step}</span>
                      <p className="text-xs font-semibold">{s.title}</p>
                      <p className="text-[11px] text-zinc-500 leading-relaxed">{s.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : schemaError ? (
            <div className="border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-zinc-700 dark:text-zinc-300" />
              <div className="text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                <p className="font-semibold">Database inspection error</p>
                <p>{schemaError}</p>
              </div>
            </div>
          ) : null}

          {schema && (
            <>
              {/* Tabs */}
              <div className="flex items-center gap-1 border-b border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                {(
                  [
                    { id: 'rows', label: 'Tables & Rows', icon: Table2 },
                    { id: 'schema', label: 'Schema & Relationships', icon: Link2 },
                    { id: 'create', label: 'Create Table', icon: Plus },
                    { id: 'rls', label: 'Access & RLS', icon: Shield },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`h-10 px-3.5 text-xs font-medium inline-flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-[#09090b] dark:border-[#fafafa] text-[#09090b] dark:text-[#fafafa]'
                          : 'border-transparent text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {mutationSuccess && (
                <div className="border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 rounded-xl px-4 py-3 text-xs flex items-center justify-between gap-2">
                  <span>{mutationSuccess}</span>
                  <button type="button" onClick={() => setMutationSuccess(null)} aria-label="Dismiss message">
                    <X className="w-3.5 h-3.5 text-zinc-500" />
                  </button>
                </div>
              )}

              {/* Tab: Tables & Rows */}
              {tab === 'rows' && (
                <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-5">
                  <aside className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-3 h-fit">
                    <p className="px-2 pb-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                      Public tables ({schema.tables.length})
                    </p>
                    {schema.tables.length === 0 ? (
                      <p className="px-2 py-4 text-xs text-zinc-500">No tables found yet.</p>
                    ) : (
                      <ul className="space-y-0.5">
                        {schema.tables.map((t) => (
                          <li key={t.name}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTable(t.name);
                                setOffset(0);
                              }}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-mono transition-colors flex items-center justify-between ${
                                selectedTable === t.name
                                  ? 'bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] font-medium'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <span className="truncate">{t.name}</span>
                              <span className="text-[10px] opacity-70">{t.columns.length}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </aside>

                  <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden min-w-0">
                    <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-sm font-semibold font-mono">{selectedTable || 'Select a table'}</h3>
                        <p className="text-[11px] text-zinc-500">
                          {totalRows} row{totalRows === 1 ? '' : 's'}
                          {primaryKeyCol ? ` · primary key: ${primaryKeyCol}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void loadRows()}
                          disabled={!selectedTable || rowsLoading}
                          className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
                        >
                          Reload
                        </button>
                        <button
                          type="button"
                          onClick={openInsertModal}
                          disabled={!selectedTable}
                          className="h-8 px-3 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Insert row
                        </button>
                      </div>
                    </div>

                    {rowsError && (
                      <div className="m-4 p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300">
                        {rowsError}
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      {rowsLoading ? (
                        <div className="p-10 text-center text-xs text-zinc-500">Loading records from Supabase…</div>
                      ) : !selectedTable ? (
                        <div className="p-10 text-center text-xs text-zinc-500">
                          Create or select a table to view records.
                        </div>
                      ) : rows.length === 0 ? (
                        <div className="p-10 text-center text-xs text-zinc-500">
                          This table currently has 0 visible rows.
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                              {visibleColumns.map((col) => (
                                <th
                                  key={col}
                                  className="px-3.5 py-2.5 text-[11px] font-mono font-medium text-zinc-500 whitespace-nowrap"
                                >
                                  {col}
                                </th>
                              ))}
                              <th className="px-3.5 py-2.5 text-[11px] font-mono font-medium text-zinc-500 text-right whitespace-nowrap">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                            {rows.map((row, idx) => (
                              <tr key={primaryKeyCol ? String(row[primaryKeyCol] ?? idx) : idx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30">
                                {visibleColumns.map((col) => (
                                  <td
                                    key={col}
                                    className="px-3.5 py-2.5 text-xs font-mono text-zinc-700 dark:text-zinc-300 max-w-[220px] truncate"
                                    title={formatCellValue(row[col])}
                                  >
                                    {formatCellValue(row[col])}
                                  </td>
                                ))}
                                <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(row)}
                                      disabled={!primaryKeyCol}
                                      className="p-1.5 rounded-md border border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] disabled:opacity-30"
                                      aria-label="Edit row"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteRow(row)}
                                      disabled={!primaryKeyCol}
                                      className="p-1.5 rounded-md border border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] disabled:opacity-30"
                                      aria-label="Delete row"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>

                    {totalRows > limit && (
                      <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
                        <span>
                          Showing {offset + 1}–{Math.min(offset + limit, totalRows)} of {totalRows}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setOffset((o) => Math.max(0, o - limit))}
                            disabled={offset === 0}
                            className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 inline-flex items-center gap-1"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" /> Prev
                          </button>
                          <button
                            type="button"
                            onClick={() => setOffset((o) => o + limit)}
                            disabled={offset + limit >= totalRows}
                            className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 inline-flex items-center gap-1"
                          >
                            Next <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* Tab: Schema & Relationships */}
              {tab === 'schema' && (
                <div className="space-y-4">
                  {schema.tables.length === 0 ? (
                    <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8 text-center text-xs text-zinc-500">
                      No tables exposed by PostgREST schema yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {schema.tables.map((t) => (
                        <div
                          key={t.name}
                          className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl overflow-hidden"
                        >
                          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                            <span className="text-sm font-mono font-semibold">{t.name}</span>
                            <span className="text-[11px] text-zinc-500 font-mono">
                              {t.columns.length} cols
                            </span>
                          </div>
                          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                            {t.columns.map((c) => (
                              <li key={c.name} className="px-4 py-2 flex items-center justify-between gap-2 text-xs">
                                <span className="font-mono flex items-center gap-1.5 truncate">
                                  {c.primaryKey && <KeyRound className="w-3 h-3 text-zinc-500 shrink-0" />}
                                  <span>{c.name}</span>
                                </span>
                                <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                                  {c.type}
                                  {c.required ? ' · NOT NULL' : ''}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {t.relationships.length > 0 && (
                            <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-1">
                              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                                Foreign key relationships
                              </p>
                              {t.relationships.map((rel, idx) => (
                                <p key={idx} className="text-xs font-mono text-zinc-600 dark:text-zinc-400">
                                  {rel.column} → {rel.references}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab: Create Table */}
              {tab === 'create' && (
                <form
                  onSubmit={(e) => void handleCreateTable(e)}
                  className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-5"
                >
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold">Create table (RLS enabled by default)</h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Identifiers and column types are strictly validated server-side before generating SQL.
                      {!schema.ddlEnabled &&
                        ' Add a Supabase Management Access Token in Integrations to execute DDL automatically; otherwise copy the generated SQL below.'}
                    </p>
                  </div>

                  <div className="max-w-sm space-y-1.5">
                    <label htmlFor="db-table-name" className="text-xs font-medium block">
                      Table name
                    </label>
                    <input
                      id="db-table-name"
                      type="text"
                      required
                      value={newTableName}
                      onChange={(e) => setNewTableName(e.target.value)}
                      placeholder="e.g. invoices"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono focus:outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
                    />
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">Columns</span>
                      <button
                        type="button"
                        onClick={() => setColumns((prev) => [...prev, emptyColumnDraft()])}
                        className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-1 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add column
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {columns.map((col, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                        >
                          <div className="sm:col-span-3 space-y-1">
                            <label className="text-[10px] font-mono text-zinc-500">Name</label>
                            <input
                              type="text"
                              required
                              value={col.name}
                              onChange={(e) =>
                                setColumns((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                                )
                              }
                              placeholder="column_name"
                              className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-xs font-mono"
                            />
                          </div>
                          <div className="sm:col-span-2 space-y-1">
                            <label className="text-[10px] font-mono text-zinc-500">Type</label>
                            <RichSelect
                              ariaLabel={`Column ${idx + 1} type`}
                              value={col.type}
                              onChange={(val) =>
                                setColumns((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, type: val } : item))
                                )
                              }
                              size="sm"
                              triggerClassName="w-full font-mono bg-white dark:bg-[#09090b]"
                              options={allowedTypes.map((t) => ({
                                value: t,
                                label: t,
                              }))}
                            />
                          </div>
                          <div className="sm:col-span-4 space-y-1">
                            <label className="text-[10px] font-mono text-zinc-500">
                              Foreign key (optional table.col)
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              <input
                                type="text"
                                value={col.referencesTable}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, referencesTable: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="ref table"
                                className="w-full h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-xs font-mono"
                              />
                              <input
                                type="text"
                                value={col.referencesColumn}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, referencesColumn: e.target.value } : item
                                    )
                                  )
                                }
                                placeholder="ref col"
                                className="w-full h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#09090b] text-xs font-mono"
                              />
                            </div>
                          </div>
                          <div className="sm:col-span-2 flex items-center gap-3 text-[11px] h-9">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={col.primaryKey}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, primaryKey: e.target.checked } : item
                                    )
                                  )
                                }
                              />
                              PK
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={col.nullable}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, nullable: e.target.checked } : item
                                    )
                                  )
                                }
                              />
                              Null
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={col.unique}
                                onChange={(e) =>
                                  setColumns((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, unique: e.target.checked } : item
                                    )
                                  )
                                }
                              />
                              Uniq
                            </label>
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              disabled={columns.length <= 1}
                              onClick={() => setColumns((prev) => prev.filter((_, i) => i !== idx))}
                              className="h-9 w-9 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center text-zinc-500 hover:text-[#09090b] dark:hover:text-[#fafafa] disabled:opacity-30"
                              aria-label="Remove column"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {createError && (
                    <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs text-zinc-700 dark:text-zinc-300">
                      {createError}
                    </div>
                  )}
                  {createSuccess && (
                    <div className="p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium">
                      {createSuccess}
                    </div>
                  )}
                  {createSql && (
                    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                        <span className="text-[11px] font-mono text-zinc-500">Generated SQL</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy('create-sql', createSql)}
                          className="text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-80"
                        >
                          {copiedKey === 'create-sql' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          {copiedKey === 'create-sql' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">{createSql}</pre>
                    </div>
                  )}

                  <div className="flex items-center justify-end">
                    <button
                      type="submit"
                      disabled={createBusy}
                      className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                    >
                      {createBusy
                        ? 'Processing…'
                        : schema.ddlEnabled
                          ? 'Create table in Supabase'
                          : 'Validate & generate SQL'}
                    </button>
                  </div>
                </form>
              )}

              {/* Tab: Access & RLS */}
              {tab === 'rls' && (
                <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold">Row Level Security (RLS) policy template</h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Restrict table access so authenticated users can only read and modify their own rows.
                      </p>
                    </div>
                    <RichSelect
                      ariaLabel="Select table for RLS policy"
                      value={selectedTable}
                      onChange={setSelectedTable}
                      size="sm"
                      align="right"
                      triggerClassName="min-w-[160px] font-mono"
                      options={
                        schema.tables.length === 0
                          ? [{ value: 'items', label: 'items', logoId: 'postgresql' }]
                          : schema.tables.map((t) => ({
                              value: t.name,
                              label: t.name,
                              logoId: 'postgresql',
                            }))
                      }
                    />
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                      <span className="text-[11px] font-mono text-zinc-500">PostgreSQL Policy SQL</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('rls-sql', rlsSql)}
                        disabled={!rlsSql}
                        className="text-[11px] font-medium inline-flex items-center gap-1 hover:opacity-80 disabled:opacity-40"
                      >
                        {copiedKey === 'rls-sql' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {copiedKey === 'rls-sql' ? 'Copied' : 'Copy SQL'}
                      </button>
                    </div>
                    <pre className="p-4 text-xs font-mono overflow-x-auto leading-relaxed">
                      {rlsLoading ? 'Generating safe policy template…' : rlsSql}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-[#0d0d10] p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-zinc-500" />
                      <h4 className="text-xs font-semibold">RLS Launch Checklist</h4>
                    </div>
                    <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-zinc-500" />
                        <span>Confirm Row Level Security is enabled on every table in the <code className="font-mono text-[11px]">public</code> schema.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-zinc-500" />
                        <span>Avoid permissive <code className="font-mono text-[11px]">USING (true)</code> policies for write or private-data operations.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-zinc-500" />
                        <span>Keep <code className="font-mono text-[11px]">service_role</code> keys strictly server-side; never expose them in client bundles.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Row Insert / Edit modal */}
          {modalMode && (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <form
                onSubmit={(e) => void handleSubmitRow(e)}
                className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">
                    {modalMode === 'insert'
                      ? `Insert row into ${selectedTable}`
                      : `Edit row (${primaryKeyCol}=${editingPkValue})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    aria-label="Close modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <textarea
                  value={jsonDraft}
                  onChange={(e) => setJsonDraft(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  className="w-full p-3 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#09090b] text-xs font-mono focus:outline-none focus:border-[#09090b] dark:focus:border-[#fafafa]"
                />
                {mutationError && (
                  <p className="text-xs p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900">
                    {mutationError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="h-9 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={mutationBusy}
                    className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-semibold disabled:opacity-50"
                  >
                    {mutationBusy ? 'Saving…' : modalMode === 'insert' ? 'Insert row' : 'Save changes'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
