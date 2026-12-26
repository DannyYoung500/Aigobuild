import { useState, type FormEvent } from 'react';
import { Loader2, ShieldAlert, X } from 'lucide-react';
import { apiRequest } from '../services/apiClient';
import type { ToolContextItem } from '../services/aiClient';
import type { PublicConnector } from '../types';
import { ProviderLogo } from './ProviderLogo';

export function WriteActionModal({
  workspaceId,
  connector,
  onClose,
  onSuccess,
}: {
  workspaceId: string;
  connector: PublicConnector;
  onClose: () => void;
  onSuccess: (item: ToolContextItem) => void;
}) {
  const [repo, setRepo] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [deploymentId, setDeploymentId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [parentPageId, setParentPageId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const actionMeta =
    connector.provider === 'github'
      ? { title: 'Create GitHub issue', desc: 'Opens a new issue directly on the selected repository.' }
      : connector.provider === 'vercel'
      ? { title: 'Trigger Vercel redeploy', desc: 'Triggers a fresh production deployment from an existing deployment ID.' }
      : { title: 'Create Notion page', desc: 'Creates a new child page under the specified Notion parent page ID.' };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload =
        connector.provider === 'github'
          ? { action: 'github_create_issue', confirm: true, repo: repo.trim(), title: title.trim(), body }
          : connector.provider === 'vercel'
          ? { action: 'vercel_redeploy', confirm: true, deploymentId: deploymentId.trim(), name: projectName.trim() || 'project' }
          : { action: 'notion_create_page', confirm: true, parentPageId: parentPageId.trim(), title: title.trim(), content: body };

      const res = await apiRequest<{
        ok: boolean;
        provider: string;
        label: string;
        url: string | null;
        summary: string;
      }>(`/api/workspaces/${encodeURIComponent(workspaceId)}/tools/${encodeURIComponent(connector.id)}/write`, {
        method: 'POST',
        body: payload,
      });

      onSuccess({
        provider: res.provider,
        label: res.label,
        summary: res.url ? `${res.summary} (${res.url})` : res.summary,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Confirm ${actionMeta.title}`}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProviderLogo providerId={connector.provider} size={32} />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold">{actionMeta.title}</h2>
              <p className="text-[11px] text-zinc-500 truncate">
                {connector.accountLabel || connector.accountInfo.email || connector.accountInfo.login || connector.label}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel action"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b] px-3 py-2 text-[11px] text-zinc-600 dark:text-zinc-400 flex items-start gap-2">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-500" />
            <span>{actionMeta.desc} Nothing runs until you confirm below.</span>
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 px-3 py-2 text-xs">
              {error}
            </p>
          )}

          {connector.provider === 'github' && (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Repository (owner/repo)</span>
                <input
                  required
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  placeholder="acme/web-app"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Issue title</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Improve mobile spacing on checkout"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Description</span>
                <textarea
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Optional details or reproduction steps..."
                  className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs resize-none"
                />
              </label>
            </>
          )}

          {connector.provider === 'vercel' && (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Existing deployment ID</span>
                <input
                  required
                  value={deploymentId}
                  onChange={(e) => setDeploymentId(e.target.value)}
                  placeholder="dpl_..."
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Project name</span>
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="my-web-app"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </label>
            </>
          )}

          {connector.provider === 'notion' && (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Parent page ID</span>
                <input
                  required
                  value={parentPageId}
                  onChange={(e) => setParentPageId(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Page title</span>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Build Architecture Notes"
                  className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">Initial content</span>
                <textarea
                  rows={3}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Optional summary paragraph..."
                  className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-xs resize-none"
                />
              </label>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0d0d10] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-8 px-3.5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-3 h-3 animate-spin" />}
            Confirm &amp; run
          </button>
        </div>
      </form>
    </div>
  );
}
