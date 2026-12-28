import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { LoadingScreen } from '../components/LoadingScreen';
import { OwnerAiUsageView } from '../components/owner/OwnerAiUsageView';
import { OwnerApiKeysView } from '../components/owner/OwnerApiKeysView';
import { OwnerAuditLogsView } from '../components/owner/OwnerAuditLogsView';
import { OwnerBillingView } from '../components/owner/OwnerBillingView';
import { OwnerDeploymentsView } from '../components/owner/OwnerDeploymentsView';
import { OwnerHealthView } from '../components/owner/OwnerHealthView';
import { OwnerIntegrationsView } from '../components/owner/OwnerIntegrationsView';
import { OwnerOverviewView } from '../components/owner/OwnerOverviewView';
import { OwnerProjectsView } from '../components/owner/OwnerProjectsView';
import { OwnerRecommendationsView } from '../components/owner/OwnerRecommendationsView';
import { OwnerRolesView } from '../components/owner/OwnerRolesView';
import { OwnerSecurityView } from '../components/owner/OwnerSecurityView';
import { OwnerSettingsView } from '../components/owner/OwnerSettingsView';
import { OwnerShell } from '../components/owner/OwnerShell';
import { OwnerSupportView } from '../components/owner/OwnerSupportView';
import { OwnerTemplatesView } from '../components/owner/OwnerTemplatesView';
import { OwnerUsersView } from '../components/owner/OwnerUsersView';
import { OwnerWorkspacesView } from '../components/owner/OwnerWorkspacesView';
import { useApp } from '../context/AppContext';
import type {
  DailySeriesPoint,
  OwnerDateRange,
  OwnerOverviewResponse,
  OwnerSection,
  OwnerSecurityEvent,
  OwnerSessionResponse,
} from '../ownerTypes';
import { apiRequest } from '../services/apiClient';
import { listAllProjectsForOwner } from '../services/ownerFirestore';
import type { Project } from '../types';

function buildClientProjectSeries(projects: Project[], range: OwnerDateRange): DailySeriesPoint[] {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 30;
  const start = new Date(now);
  const todayUtc = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const counts = new Map<string, number>();

  for (const p of projects) {
    if (!p.createdAt) continue;
    const key = new Date(p.createdAt).toISOString().slice(0, 10);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const out: DailySeriesPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const ms = todayUtc - i * dayMs;
    const key = new Date(ms).toISOString().slice(0, 10);
    const label = new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    out.push({ date: key, label, count: counts.get(key) ?? 0 });
  }
  return out;
}

export function OwnerPage() {
  const { user, displayName, navigate, logout } = useApp();
  const [authState, setAuthState] = useState<'checking' | 'authorized' | 'denied'>('checking');
  const [deniedMessage, setDeniedMessage] = useState('');
  const [section, setSection] = useState<OwnerSection>('overview');
  const [dateRange, setDateRange] = useState<OwnerDateRange>('30d');

  const [overview, setOverview] = useState<OwnerOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);

  const [alerts, setAlerts] = useState<OwnerSecurityEvent[]>([]);

  // Verify owner session on the server (never trust client-side email alone)
  useEffect(() => {
    let active = true;
    if (!user) {
      navigate('/login');
      return;
    }
    setAuthState('checking');
    void apiRequest<OwnerSessionResponse>('/api/owner/session')
      .then((res) => {
        if (!active) return;
        if (res.authorized) {
          setAuthState('authorized');
        } else {
          setDeniedMessage(res.error || 'Access denied.');
          setAuthState('denied');
        }
      })
      .catch((err) => {
        if (!active) return;
        setDeniedMessage(
          err instanceof Error
            ? err.message
            : 'Access denied. Only authorized platform owners may access this area.'
        );
        setAuthState('denied');
      });

    return () => {
      active = false;
    };
  }, [user, navigate]);

  // Redirect unauthorized signed-in users cleanly away from /owner
  useEffect(() => {
    if (authState !== 'denied') return;
    const t = window.setTimeout(() => {
      navigate('/dashboard');
    }, 1800);
    return () => window.clearTimeout(t);
  }, [authState, navigate]);

  const loadOverview = useCallback(async () => {
    if (authState !== 'authorized') return;
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const res = await apiRequest<OwnerOverviewResponse>(`/api/owner/overview?range=${dateRange}`);
      setOverview(res);
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Unable to load overview metrics.');
    } finally {
      setOverviewLoading(false);
    }
  }, [authState, dateRange]);

  const loadProjects = useCallback(async () => {
    if (authState !== 'authorized') return;
    setProjectsLoading(true);
    setProjectsError(null);
    try {
      const list = await listAllProjectsForOwner();
      setProjects(list);
    } catch (err) {
      setProjectsError(
        err instanceof Error
          ? err.message
          : 'Unable to read all projects from Cloud Firestore.'
      );
    } finally {
      setProjectsLoading(false);
    }
  }, [authState]);

  const loadAlerts = useCallback(async () => {
    if (authState !== 'authorized') return;
    try {
      const res = await apiRequest<{ events: OwnerSecurityEvent[] }>('/api/owner/security');
      setAlerts(res.events);
    } catch {
      setAlerts([]);
    }
  }, [authState]);

  useEffect(() => {
    if (authState === 'authorized') {
      void loadOverview();
      void loadProjects();
      void loadAlerts();
    }
  }, [authState, loadOverview, loadProjects, loadAlerts]);

  const projectSeries = useMemo(
    () => buildClientProjectSeries(projects, dateRange),
    [projects, dateRange]
  );

  if (authState === 'checking') {
    return <LoadingScreen message="Verifying owner authorization…" />;
  }

  if (authState === 'denied') {
    return (
      <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111113] p-8 text-center space-y-4">
          <ShieldAlert className="w-8 h-8 text-zinc-400 mx-auto" />
          <div className="space-y-1.5">
            <h1 className="font-display text-lg font-semibold">Owner access required</h1>
            <p className="text-xs text-zinc-400 leading-relaxed">{deniedMessage}</p>
          </div>
          <p className="text-[11px] text-zinc-500">Redirecting you back to your workspace…</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="h-9 px-4 rounded-lg bg-[#fafafa] text-[#09090b] text-xs font-semibold"
          >
            Return to dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <OwnerShell
      section={section}
      onSelectSection={setSection}
      dateRange={dateRange}
      onDateRangeChange={setDateRange}
      ownerEmail={user?.email ?? ''}
      ownerName={displayName}
      ownerPhotoUrl={user?.photoURL}
      alerts={alerts}
      announcement={overview?.announcement ?? null}
      onRefreshAll={() => {
        void loadOverview();
        void loadProjects();
        void loadAlerts();
      }}
      onExitToStudio={() => navigate('/dashboard')}
      onSignOut={() => void logout()}
    >
      {section === 'overview' && (
        <OwnerOverviewView
          data={overview}
          loading={overviewLoading}
          error={overviewError}
          projects={projects}
          projectSeries={projectSeries}
          firestoreError={projectsError}
          onRefresh={() => {
            void loadOverview();
            void loadProjects();
            void loadAlerts();
          }}
          onNavigateSection={setSection}
        />
      )}
      {section === 'recommendations' && (
        <OwnerRecommendationsView
          ownerEmail={user?.email ?? ''}
          onNavigateSection={setSection}
        />
      )}
      {section === 'users' && <OwnerUsersView projects={projects} />}
      {section === 'workspaces' && <OwnerWorkspacesView />}
      {section === 'projects' && (
        <OwnerProjectsView
          projects={projects}
          loading={projectsLoading}
          error={projectsError}
          onRefresh={() => void loadProjects()}
        />
      )}
      {section === 'templates' && <OwnerTemplatesView />}
      {section === 'ai-usage' && <OwnerAiUsageView dateRange={dateRange} />}
      {section === 'deployments' && <OwnerDeploymentsView />}
      {section === 'integrations' && <OwnerIntegrationsView />}
      {section === 'api-keys' && <OwnerApiKeysView />}
      {section === 'billing' && <OwnerBillingView />}
      {section === 'roles' && <OwnerRolesView />}
      {section === 'support' && <OwnerSupportView />}
      {section === 'security' && <OwnerSecurityView />}
      {section === 'audit-logs' && <OwnerAuditLogsView />}
      {section === 'health' && <OwnerHealthView onNavigateSection={setSection} />}
      {section === 'settings' && (
        <OwnerSettingsView
          onSettingsUpdated={() => {
            void loadOverview();
            void loadAlerts();
          }}
        />
      )}
    </OwnerShell>
  );
}
