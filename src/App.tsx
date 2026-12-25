/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { StudioAuthGate } from './components/StudioAuthGate';
import { AppProvider, useApp } from './context/AppContext';
import { AccountPage } from './pages/AccountPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuthPage } from './pages/AuthPage';
import { BillingPage } from './pages/BillingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DatabasePage } from './pages/DatabasePage';
import { DeploymentsPage } from './pages/DeploymentsPage';
import { DocsPage } from './pages/DocsPage';
import { EditorPage } from './pages/EditorPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { LandingPage } from './pages/LandingPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TeamPage } from './pages/TeamPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { WorkspacePage } from './pages/WorkspacePage';
import type { RoutePath } from './types';

const PUBLIC_PATHS = new Set<RoutePath>(['/', '/login', '/signup', '/templates', '/docs']);

const GATE_LABELS: Partial<Record<RoutePath, { title: string; desc: string }>> = {
  '/dashboard': {
    title: 'Home Dashboard',
    desc: 'Sign in to launch AI builds, manage projects, and access your connected workspace tools.',
  },
  '/projects': {
    title: 'Projects',
    desc: 'Sign in to open, rename, customize, and sync your saved AigoBuild applications.',
  },
  '/workspace': {
    title: 'AI Workspace',
    desc: 'Sign in to generate source files, inspect live previews, restore snapshots, and deploy apps.',
  },
  '/editor': {
    title: 'Code Editor',
    desc: 'Sign in to edit and save your project files across devices.',
  },
  '/integrations': {
    title: 'Integrations',
    desc: 'Sign in to connect verified providers including Gmail, Google Drive, GitHub, Figma, Supabase, and Vercel.',
  },
  '/database': {
    title: 'Database Manager',
    desc: 'Sign in to connect Supabase and manage tables, schemas, and records securely.',
  },
  '/deployments': {
    title: 'Deployment Center',
    desc: 'Sign in to push repositories to GitHub, deploy to Vercel, and monitor live builds.',
  },
  '/analytics': {
    title: 'Usage Analytics',
    desc: 'Sign in to view recorded AI requests, builds, deployments, and token usage.',
  },
  '/team': {
    title: 'Workspace & Team',
    desc: 'Sign in to manage workspace members, invitations, and role permissions.',
  },
  '/billing': {
    title: 'Billing',
    desc: 'Sign in to view your workspace usage summary and connected provider billing details.',
  },
  '/settings': {
    title: 'Settings',
    desc: 'Sign in to customize your studio preferences and workspace defaults.',
  },
  '/account': {
    title: 'Account',
    desc: 'Sign in to manage your AigoBuild profile and sign-in settings.',
  },
};

function Router() {
  const { route, authReady, user } = useApp();

  const isPublic = PUBLIC_PATHS.has(route.path);
  if (!authReady && route.path !== '/') {
    return <LoadingScreen message="Preparing your AigoBuild studio…" />;
  }

  // Keep Landing, Templates, Docs, Login, and Signup public; require sign-in for studio routes
  if (authReady && !user && !isPublic) {
    const meta = GATE_LABELS[route.path] ?? {
      title: 'AigoBuild Studio',
      desc: 'Sign in to access your workspace, saved projects, and connected integrations.',
    };
    return <StudioAuthGate sectionTitle={meta.title} description={meta.desc} />;
  }

  switch (route.path) {
    case '/':
      return <LandingPage />;
    case '/login':
      return <AuthPage mode="login" />;
    case '/signup':
      return <AuthPage mode="signup" />;
    case '/dashboard':
      return <DashboardPage />;
    case '/projects':
      return <ProjectsPage />;
    case '/templates':
      return <TemplatesPage />;
    case '/database':
      return <DatabasePage />;
    case '/integrations':
      return <IntegrationsPage />;
    case '/deployments':
      return <DeploymentsPage />;
    case '/analytics':
      return <AnalyticsPage />;
    case '/team':
      return <TeamPage />;
    case '/billing':
      return <BillingPage />;
    case '/docs':
      return <DocsPage />;
    case '/workspace':
      return <WorkspacePage />;
    case '/editor':
      return <EditorPage />;
    case '/settings':
      return <SettingsPage />;
    case '/account':
      return <AccountPage />;
    default:
      return <LandingPage />;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <Router />
      </AppProvider>
    </ErrorBoundary>
  );
}
