import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  UserPlus,
} from 'lucide-react';
import {
  clearGoogleWorkspaceSession,
  connectGoogleWorkspace,
  getGoogleWorkspaceProfile,
  getGoogleWorkspaceToken,
  GoogleWorkspaceAuthError,
  listDriveFiles,
  listRecentGmailMessages,
  subscribeGoogleWorkspace,
  type DriveFileItem,
  type GmailMessageSummary,
  type GoogleWorkspaceProfile,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ProviderLogo } from './ProviderLogo';
import { UserAvatar } from './UserAvatar';

export type GoogleServiceKind = 'gmail' | 'gdrive' | 'gdocs' | 'gsheets';

const SERVICE_META: Record<
  GoogleServiceKind,
  { title: string; listTitle: string; mimeFilter?: string; emptyText: string }
> = {
  gmail: {
    title: 'Gmail',
    listTitle: 'Recent inbox messages',
    emptyText: 'No recent Gmail messages found.',
  },
  gdrive: {
    title: 'Google Drive',
    listTitle: 'Recent Google Drive files',
    emptyText: 'No matching Google Drive files found.',
  },
  gdocs: {
    title: 'Google Docs',
    listTitle: 'Recent Google Docs',
    mimeFilter: 'application/vnd.google-apps.document',
    emptyText: 'No matching Google Docs found.',
  },
  gsheets: {
    title: 'Google Sheets',
    listTitle: 'Recent Google Sheets',
    mimeFilter: 'application/vnd.google-apps.spreadsheet',
    emptyText: 'No matching Google Sheets found.',
  },
};

export function GoogleWorkspacePanel({ service }: { service: GoogleServiceKind }) {
  const meta = SERVICE_META[service];
  const [token, setToken] = useState<string | null>(() => getGoogleWorkspaceToken());
  const [profile, setProfile] = useState<GoogleWorkspaceProfile | null>(() => getGoogleWorkspaceProfile());
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeGoogleWorkspace(() => {
      setToken(getGoogleWorkspaceToken());
      setProfile(getGoogleWorkspaceProfile());
    });
  }, []);

  const loadData = useCallback(
    async (activeToken: string, query = '') => {
      setLoading(true);
      setFetchError(null);
      try {
        if (service === 'gmail') {
          const list = await listRecentGmailMessages(activeToken, 10);
          setMessages(list);
        } else {
          const list = await listDriveFiles(activeToken, query, meta.mimeFilter);
          setFiles(list);
        }
      } catch (err) {
        if (err instanceof GoogleWorkspaceAuthError && err.status === 401) {
          setAuthError(err.message);
        } else {
          setFetchError(err instanceof Error ? err.message : 'Failed to load live Google data.');
        }
      } finally {
        setLoading(false);
      }
    },
    [service, meta.mimeFilter]
  );

  useEffect(() => {
    if (token) {
      void loadData(token, service !== 'gmail' ? searchQuery : '');
    } else {
      setMessages([]);
      setFiles([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, service]);

  const handleConnect = async () => {
    setConnecting(true);
    setAuthError(null);
    setFetchError(null);
    try {
      const res = await connectGoogleWorkspace();
      setToken(res.accessToken);
      setProfile(res.profile);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked. Allow pop-ups and try again.'
      );
    } finally {
      setConnecting(false);
    }
  };

  if (!token) {
    return (
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-5 space-y-4">
        <div className="flex items-start gap-3">
          <ProviderLogo providerId={service} size={38} />
          <div className="space-y-1 min-w-0">
            <h3 className="font-display text-sm font-semibold tracking-tight">
              Authorize {meta.title}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Sign in with Google to grant read-only access for {meta.title}. You will choose your Google account in the popup window. Access tokens remain strictly in browser memory and clear on sign-out.
            </p>
          </div>
        </div>

        {authError && (
          <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}

        <GoogleSignInButton
          label={connecting ? 'Opening Google…' : `Connect ${meta.title} with Google`}
          onClick={() => void handleConnect()}
          disabled={connecting}
          className="w-full"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Provider logo shown SEPARATELY from the connected Google user's real profile photo & email */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <ProviderLogo providerId={service} size={36} />
          <span className="text-zinc-400 text-xs shrink-0" aria-hidden="true">→</span>
          <UserAvatar
            photoUrl={profile?.picture}
            name={profile?.name}
            email={profile?.email}
            size={36}
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{profile?.name || 'Google Account'}</p>
            <p className="text-[11px] text-zinc-500 truncate">{profile?.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => void handleConnect()}
            disabled={connecting}
            className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <UserPlus className="w-3 h-3" />
            Switch account
          </button>
          <button
            type="button"
            onClick={() => void loadData(token, searchQuery)}
            disabled={loading}
            aria-label={`Refresh ${meta.title}`}
            className="h-8 w-8 rounded-lg border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => clearGoogleWorkspaceSession()}
            className="h-8 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-[11px] font-medium inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
          >
            <LogOut className="w-3 h-3" />
            Disconnect
          </button>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3 text-xs flex items-center justify-between gap-3">
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => void loadData(token, searchQuery)}
            className="underline underline-offset-4 font-medium shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-xs font-semibold">{meta.listTitle}</h3>
          {service !== 'gmail' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadData(token, searchQuery);
              }}
              className="relative flex-1 sm:flex-none sm:w-56"
            >
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${meta.title}…`}
                className="w-full h-8 pl-8 pr-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-transparent text-xs focus:outline-none focus:border-zinc-500"
              />
            </form>
          )}
        </div>

        {loading ? (
          <div className="space-y-2">
            <div className="h-10 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
            <div className="h-10 rounded-lg bg-zinc-100 dark:bg-zinc-900 animate-pulse" />
          </div>
        ) : service === 'gmail' ? (
          messages.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4 text-center">{meta.emptyText}</p>
          ) : (
            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
              {messages.map((m) => (
                <div key={m.id} className="py-2.5 flex items-start gap-2.5">
                  <Mail className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs font-medium truncate">{m.subject}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{m.from}</p>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : files.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">{meta.emptyText}</p>
        ) : (
          <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
            {files.map((f) => {
              const Icon = service === 'gsheets' ? FileSpreadsheet : FileText;
              return (
                <div key={f.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{f.name}</p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {f.modifiedTime ? new Date(f.modifiedTime).toLocaleDateString() : f.mimeType}
                      </p>
                    </div>
                  </div>
                  {f.webViewLink && (
                    <a
                      href={f.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${f.name}`}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
