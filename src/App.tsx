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
import { ApiBuilderPage } from './pages/ApiBuilderPage';
import { AppDoctorPage } from './pages/AppDoctorPage';
import { AuthPage } from './pages/AuthPage';
import { AutomationsPage } from './pages/AutomationsPage';
import { BillingPage } from './pages/BillingPage';
import { CheckpointsPage } from './pages/CheckpointsPage';
import { ConversationsPage } from './pages/ConversationsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DatabasePage } from './pages/DatabasePage';
import { DeploymentsPage } from './pages/DeploymentsPage';
import { DesignSystemsPage } from './pages/DesignSystemsPage';
import { DocsPage } from './pages/DocsPage';
import { EditorPage } from './pages/EditorPage';
import { ImporterPage } from './pages/ImporterPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { LandingPage } from './pages/LandingPage';
import { MobileBuilderPage } from './pages/MobileBuilderPage';
import { OwnerPage } from './pages/OwnerPage';
import { PerformancePage } from './pages/PerformancePage';
import { PricingPage } from './pages/PricingPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { SecurityPage } from './pages/SecurityPage';
import { SettingsPage } from './pages/SettingsPage';
import { TasksPage } from './pages/TasksPage';
import { TeamPage } from './pages/TeamPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { TestingPage } from './pages/TestingPage';
import { WorkspacePage } from './pages/WorkspacePage';
import type { RoutePath } from './types';

const PUBLIC_PATHS = new Set<RoutePath>(['/', '/login', '/signup', '/templates', '/docs', '/pricing']);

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
  '/conversations': {
    title: 'Conversations',
    desc: 'Sign in to browse and resume AI conversations across all of your projects.',
  },
  '/design-systems': {
    title: 'Design Systems',
    desc: 'Sign in to manage design tokens and apply them directly to your projects.',
  },
  '/tasks': {
    title: 'AI Tasks',
    desc: 'Sign in to inspect recorded AI builds, scans, test runs, logs, and retries.',
  },
  '/checkpoints': {
    title: 'Versions & Checkpoints',
    desc: 'Sign in to inspect snapshots, compare diffs, and safely restore project versions.',
  },
  '/testing': {
    title: 'Preview & Testing',
    desc: 'Sign in to run automated build, responsiveness, accessibility, and runtime checks.',
  },
  '/security': {
    title: 'Security Inspector',
    desc: 'Sign in to scan project files for exposed secrets, XSS, RLS flaws, and env hygiene.',
  },
  '/doctor': {
    title: 'App Doctor',
    desc: 'Sign in to diagnose project issues and apply safe checkpoint-backed auto-fixes.',
  },
  '/importer': {
    title: 'Website & ZIP Importer',
    desc: 'Sign in to import existing websites, ZIP archives, or HTML files into editable projects.',
  },
  '/mobile': {
    title: 'Mobile App Builder',
    desc: 'Sign in to audit mobile readiness, preview device frames, and generate installable PWA assets.',
  },
  '/automations': {
    title: 'Automation Builder',
    desc: 'Sign in to configure event-driven workflows, validate webhooks, and inspect dry-run logs.',
  },
  '/api-builder': {
    title: 'API Builder',
    desc: 'Sign in to design REST endpoints and generate OpenAPI specs, Express routers, and fetch clients.',
  },
  '/performance': {
    title: 'Performance Monitor',
    desc: 'Sign in to audit bundle weight, render-blocking scripts, image loading, and DOM complexity.',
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
    desc: 'Sign in to manage your subscription plan, AI credits, invoices, and payment history.',
  },
  '/settings': {
    title: 'Settings',
    desc: 'Sign in to customize your studio preferences and workspace defaults.',
  },
  '/account': {
    title: 'Account',
    desc: 'Sign in to manage your AigoBuild profile and sign-in settings.',
  },
  '/owner': {
    title: 'Owner Control Centre',
    desc: 'Sign in with an authorized platform owner account to access administrative controls.',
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
    case '/pricing':
      return <PricingPage />;
    case '/billing':
      return <BillingPage />;
    case '/docs':
      return <DocsPage />;
    case '/workspace':
      return <WorkspacePage />;
    case '/editor':
      return <EditorPage />;
    case '/conversations':
      return <ConversationsPage />;
    case '/design-systems':
      return <DesignSystemsPage />;
    case '/tasks':
      return <TasksPage />;
    case '/checkpoints':
      return <CheckpointsPage />;
    case '/testing':
      return <TestingPage />;
    case '/security':
      return <SecurityPage />;
    case '/doctor':
      return <AppDoctorPage />;
    case '/importer':
      return <ImporterPage />;
    case '/mobile':
      return <MobileBuilderPage />;
    case '/automations':
      return <AutomationsPage />;
    case '/api-builder':
      return <ApiBuilderPage />;
    case '/performance':
      return <PerformancePage />;
    case '/settings':
      return <SettingsPage />;
    case '/account':
      return <AccountPage />;
    case '/owner':
      return <OwnerPage />;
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
