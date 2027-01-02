/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingScreen } from './components/LoadingScreen';
import { StudioAuthGate } from './components/StudioAuthGate';
import { AppProvider, useApp } from './context/AppContext';
import type { RoutePath } from './types';

const AccountPage = lazy(() => import('./pages/AccountPage').then((module) => ({ default: module.AccountPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));
const ApiBuilderPage = lazy(() => import('./pages/ApiBuilderPage').then((module) => ({ default: module.ApiBuilderPage })));
const AppDoctorPage = lazy(() => import('./pages/AppDoctorPage').then((module) => ({ default: module.AppDoctorPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((module) => ({ default: module.AuthPage })));
const AutomationsPage = lazy(() => import('./pages/AutomationsPage').then((module) => ({ default: module.AutomationsPage })));
const BillingPage = lazy(() => import('./pages/BillingPage').then((module) => ({ default: module.BillingPage })));
const CheckpointsPage = lazy(() => import('./pages/CheckpointsPage').then((module) => ({ default: module.CheckpointsPage })));
const ConversationsPage = lazy(() => import('./pages/ConversationsPage').then((module) => ({ default: module.ConversationsPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const DatabasePage = lazy(() => import('./pages/DatabasePage').then((module) => ({ default: module.DatabasePage })));
const DeploymentsPage = lazy(() => import('./pages/DeploymentsPage').then((module) => ({ default: module.DeploymentsPage })));
const DesignSystemsPage = lazy(() => import('./pages/DesignSystemsPage').then((module) => ({ default: module.DesignSystemsPage })));
const DocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.DocsPage })));
const EditorPage = lazy(() => import('./pages/EditorPage').then((module) => ({ default: module.EditorPage })));
const ImporterPage = lazy(() => import('./pages/ImporterPage').then((module) => ({ default: module.ImporterPage })));
const IntegrationsPage = lazy(() => import('./pages/IntegrationsPage').then((module) => ({ default: module.IntegrationsPage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })));
const MobileBuilderPage = lazy(() => import('./pages/MobileBuilderPage').then((module) => ({ default: module.MobileBuilderPage })));
const OwnerPage = lazy(() => import('./pages/OwnerPage').then((module) => ({ default: module.OwnerPage })));
const PerformancePage = lazy(() => import('./pages/PerformancePage').then((module) => ({ default: module.PerformancePage })));
const PricingPage = lazy(() => import('./pages/PricingPage').then((module) => ({ default: module.PricingPage })));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((module) => ({ default: module.ProjectsPage })));
const SecurityPage = lazy(() => import('./pages/SecurityPage').then((module) => ({ default: module.SecurityPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((module) => ({ default: module.TasksPage })));
const TeamPage = lazy(() => import('./pages/TeamPage').then((module) => ({ default: module.TeamPage })));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage').then((module) => ({ default: module.TemplatesPage })));
const TestingPage = lazy(() => import('./pages/TestingPage').then((module) => ({ default: module.TestingPage })));
const WorkspacePage = lazy(() => import('./pages/WorkspacePage').then((module) => ({ default: module.WorkspacePage })));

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

  const page = (() => {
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
  })();
  return (
    <Suspense fallback={<LoadingScreen message="Loading your AigoBuild workspace…" />}>
      {page}
    </Suspense>
  );
}}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <Router />
      </AppProvider>
    </ErrorBoundary>
  );
}
