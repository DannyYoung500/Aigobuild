import net from 'node:net';

export const ALLOWED_PG_TYPES = [
  'text',
  'integer',
  'bigint',
  'numeric',
  'boolean',
  'uuid',
  'timestamptz',
  'date',
  'jsonb',
] as const;

export type AllowedPgType = (typeof ALLOWED_PG_TYPES)[number];

const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;
const ENV_KEY_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;
const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const GITHUB_REPO_RE = /^[a-zA-Z0-9_.-]{1,100}\/[a-zA-Z0-9_.-]{1,100}$/;

export function validateSqlIdentifier(name: string): string | null {
  const trimmed = name.trim();
  if (!IDENTIFIER_RE.test(trimmed)) return null;
  return trimmed;
}

export function validateEnvVarKey(key: string): string | null {
  const trimmed = key.trim();
  if (!ENV_KEY_RE.test(trimmed)) return null;
  return trimmed;
}

export function validateDomainName(domain: string): string | null {
  const trimmed = domain.trim().toLowerCase();
  if (!DOMAIN_RE.test(trimmed)) return null;
  return trimmed;
}

export function validateGitHubRepo(repo: string): string | null {
  const trimmed = repo.trim();
  if (!GITHUB_REPO_RE.test(trimmed) || trimmed.includes('..')) return null;
  return trimmed;
}

export function validateSupabaseProjectUrl(rawUrl: string): { url: string; projectRef: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  const match = host.match(/^([a-z0-9-]{4,40})\.supabase\.(co|in)$/);
  if (!match) return null;
  return {
    url: `https://${host}`,
    projectRef: match[1],
  };
}

export function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipVersion = net.isIP(h);
  if (ipVersion === 4) {
    const octets = h.split('.').map(Number);
    if (octets[0] === 10) return true;
    if (octets[0] === 127) return true;
    if (octets[0] === 169 && octets[1] === 254) return true;
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true;
    if (octets[0] === 192 && octets[1] === 168) return true;
    if (octets[0] === 0) return true;
  }
  if (ipVersion === 6) {
    if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) {
      return true;
    }
  }
  return false;
}

export function validatePublicHttpsUrl(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (isPrivateOrLocalHostname(parsed.hostname)) return null;
  return parsed.toString();
}

export interface TableColumnSpec {
  name: string;
  type: AllowedPgType;
  nullable?: boolean;
  primaryKey?: boolean;
  unique?: boolean;
  defaultNow?: boolean;
  defaultUuid?: boolean;
  referencesTable?: string;
  referencesColumn?: string;
}

export function buildSafeCreateTableSql(tableName: string, columns: TableColumnSpec[]): string {
  const safeTable = validateSqlIdentifier(tableName);
  if (!safeTable) {
    throw new Error('Table name must start with a letter or underscore and use only letters, numbers, and underscores.');
  }
  if (!Array.isArray(columns) || columns.length === 0 || columns.length > 40) {
    throw new Error('Provide between 1 and 40 columns.');
  }

  const seenCols = new Set<string>();
  const defs: string[] = [];

  for (const col of columns) {
    const safeCol = validateSqlIdentifier(col.name);
    if (!safeCol) {
      throw new Error(`Invalid column name "${col.name}".`);
    }
    if (seenCols.has(safeCol.toLowerCase())) {
      throw new Error(`Duplicate column name "${safeCol}".`);
    }
    seenCols.add(safeCol.toLowerCase());

    if (!ALLOWED_PG_TYPES.includes(col.type)) {
      throw new Error(`Unsupported column type "${col.type}".`);
    }

    const parts: string[] = [`"${safeCol}"`, col.type];
    if (col.primaryKey) parts.push('PRIMARY KEY');
    if (col.unique && !col.primaryKey) parts.push('UNIQUE');
    if (!col.nullable && !col.primaryKey) parts.push('NOT NULL');
    if (col.defaultUuid && col.type === 'uuid') parts.push('DEFAULT gen_random_uuid()');
    if (col.defaultNow && (col.type === 'timestamptz' || col.type === 'date')) {
      parts.push('DEFAULT now()');
    }
    if (col.referencesTable && col.referencesColumn) {
      const refTable = validateSqlIdentifier(col.referencesTable);
      const refCol = validateSqlIdentifier(col.referencesColumn);
      if (!refTable || !refCol) {
        throw new Error('Invalid foreign key reference table or column name.');
      }
      parts.push(`REFERENCES "public"."${refTable}"("${refCol}") ON DELETE SET NULL`);
    }

    defs.push(`  ${parts.join(' ')}`);
  }

  return `CREATE TABLE IF NOT EXISTS "public"."${safeTable}" (\n${defs.join(',\n')}\n);\nALTER TABLE "public"."${safeTable}" ENABLE ROW LEVEL SECURITY;`;
}

export function buildRlsPolicySql(tableName: string): string {
  const safeTable = validateSqlIdentifier(tableName) ?? 'your_table';
  return `-- Enable Row Level Security on public.${safeTable}
ALTER TABLE "public"."${safeTable}" ENABLE ROW LEVEL SECURITY;

-- Example: allow authenticated users to read their own rows (requires user_id uuid column)
CREATE POLICY "${safeTable}_select_own"
  ON "public"."${safeTable}"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "${safeTable}_insert_own"
  ON "public"."${safeTable}"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "${safeTable}_update_own"
  ON "public"."${safeTable}"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "${safeTable}_delete_own"
  ON "public"."${safeTable}"
  FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);`;
}

export function sanitizePostHogHost(rawHost?: string): string | null {
  const candidate = (rawHost || 'https://us.posthog.com').trim();
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (host === 'us.posthog.com' || host === 'eu.posthog.com' || host === 'app.posthog.com' || host === 'us.i.posthog.com' || host === 'eu.i.posthog.com') {
    return `https://${host}`;
  }
  return null;
}
