import type { ProjectFile, RoutePath } from '../types';
import { diagnoseProject } from './appDoctor';
import { scanProjectSecurity } from './securityScanner';

export type ReadinessCategory = 'build' | 'mobile' | 'security' | 'database' | 'deploy';
export type ReadinessStatus = 'pass' | 'warn' | 'fail';

export interface ReadinessCheckItem {
  id: string;
  category: ReadinessCategory;
  title: string;
  status: ReadinessStatus;
  detail: string;
  actionLabel?: string;
  actionRoute?: RoutePath;
  aiFixable?: boolean;
}

export interface ReadinessReport {
  score: number;
  passed: number;
  warnings: number;
  failed: number;
  total: number;
  readyToShip: boolean;
  items: ReadinessCheckItem[];
}

export function evaluateReadinessChecklist(params: {
  files: ProjectFile[];
  entryFile?: string;
  vercelConnected: boolean;
  supabaseConnected: boolean;
  ddlEnabled?: boolean;
  hasSnapshot?: boolean;
}): ReadinessReport {
  const {
    files,
    entryFile = 'index.html',
    vercelConnected,
    supabaseConnected,
    ddlEnabled = false,
    hasSnapshot = false,
  } = params;

  const items: ReadinessCheckItem[] = [];
  const hasFiles = files.length > 0;
  const hasEntry = files.some((f) => f.path === entryFile) || files.some((f) => f.path.endsWith('.html'));

  // 1. Build & entry integrity
  if (!hasFiles) {
    items.push({
      id: 'build-files',
      category: 'build',
      title: 'Application source files present',
      status: 'fail',
      detail: 'Select a project with saved source files or generate one in the AI Workspace.',
      actionLabel: 'Open Workspace',
      actionRoute: '/workspace',
    });
  } else if (!hasEntry) {
    items.push({
      id: 'build-entry',
      category: 'build',
      title: 'Entry HTML file configured',
      status: 'fail',
      detail: `Expected "${entryFile}" or an HTML entry file before deploying.`,
      actionLabel: 'App Doctor',
      actionRoute: '/doctor',
      aiFixable: true,
    });
  } else {
    items.push({
      id: 'build-entry',
      category: 'build',
      title: 'Entry HTML & source files ready',
      status: 'pass',
      detail: `${files.length} source ${files.length === 1 ? 'file' : 'files'} ready including ${entryFile}.`,
    });
  }

  // 2. App Doctor diagnosis (mobile, accessibility, broken links)
  if (hasFiles) {
    const diagnosis = diagnoseProject(files, entryFile);
    const doctorErrors = diagnosis.issues.filter((i) => i.severity === 'critical');
    const mobileIssues = diagnosis.issues.filter((i) => i.category === 'mobile' || i.category === 'accessibility');

    items.push({
      id: 'doctor-health',
      category: 'build',
      title: `App Doctor health (${diagnosis.score}/100)`,
      status: doctorErrors.length > 0 ? 'fail' : diagnosis.issues.length > 0 ? 'warn' : 'pass',
      detail:
        diagnosis.issues.length === 0
          ? 'No broken references, syntax issues, or structural errors detected.'
          : `${diagnosis.issues.length} issue(s) found (${diagnosis.autoFixCount} auto-fixable).`,
      actionLabel: diagnosis.issues.length > 0 ? 'Fix in App Doctor' : undefined,
      actionRoute: diagnosis.issues.length > 0 ? '/doctor' : undefined,
      aiFixable: doctorErrors.length > 0,
    });

    items.push({
      id: 'mobile-a11y',
      category: 'mobile',
      title: 'Mobile viewport & accessibility',
      status: mobileIssues.length > 0 ? 'warn' : 'pass',
      detail:
        mobileIssues.length === 0
          ? 'Viewport meta tag and baseline accessibility checks passed.'
          : `${mobileIssues.length} mobile or accessibility improvement(s) recommended.`,
      actionLabel: mobileIssues.length > 0 ? 'Run Tests' : undefined,
      actionRoute: mobileIssues.length > 0 ? '/testing' : undefined,
      aiFixable: mobileIssues.length > 0,
    });

    // 3. Security & RLS scan
    const sec = scanProjectSecurity(files);
    const criticalSec = sec.findings.filter((f) => f.severity === 'critical' || f.severity === 'high');
    items.push({
      id: 'security-secrets',
      category: 'security',
      title: 'Secret leak & unsafe code scan',
      status: criticalSec.length > 0 ? 'fail' : sec.findings.length > 0 ? 'warn' : 'pass',
      detail:
        sec.findings.length === 0
          ? `Security score ${sec.score}/100 with no exposed keys detected.`
          : `${sec.findings.length} security finding(s) (${criticalSec.length} high/critical).`,
      actionLabel: sec.findings.length > 0 ? 'Security Inspector' : undefined,
      actionRoute: sec.findings.length > 0 ? '/security' : undefined,
      aiFixable: sec.findings.length > 0,
    });
  } else {
    items.push({
      id: 'security-secrets',
      category: 'security',
      title: 'Secret leak & unsafe code scan',
      status: 'warn',
      detail: 'Select a project with files to run security and RLS checks.',
      actionLabel: 'Security Inspector',
      actionRoute: '/security',
    });
  }

  // 4. Snapshot / rollback safety
  items.push({
    id: 'rollback-checkpoint',
    category: 'deploy',
    title: 'Recovery checkpoint saved',
    status: hasSnapshot ? 'pass' : 'warn',
    detail: hasSnapshot
      ? 'At least one local rollback snapshot is saved for this project.'
      : 'Save a snapshot in Workspace or App Doctor before shipping major changes.',
    actionLabel: hasSnapshot ? undefined : 'Checkpoints',
    actionRoute: hasSnapshot ? undefined : '/checkpoints',
  });

  // 5. Supabase & RLS readiness
  if (supabaseConnected) {
    items.push({
      id: 'supabase-conn',
      category: 'database',
      title: 'Supabase PostgreSQL connected',
      status: 'pass',
      detail: ddlEnabled
        ? 'Connected with live DDL table management enabled.'
        : 'Connected for schema/row inspection. Add a Management Token for automatic DDL.',
      actionLabel: 'Database Manager',
      actionRoute: '/database',
    });
  } else {
    items.push({
      id: 'supabase-conn',
      category: 'database',
      title: 'Supabase database & RLS setup',
      status: 'warn',
      detail: 'Not connected yet. Connect Supabase URL and keys in Integrations when ready to move off temporary storage.',
      actionLabel: 'Connect Supabase',
      actionRoute: '/integrations',
    });
  }

  // 6. Deployment provider readiness
  items.push({
    id: 'vercel-conn',
    category: 'deploy',
    title: 'Vercel deployment provider',
    status: vercelConnected ? 'pass' : 'warn',
    detail: vercelConnected
      ? 'Connected and ready to deploy previews or production builds.'
      : 'Connect Vercel in Integrations to deploy live URLs, inspect logs, and enable instant rollback.',
    actionLabel: vercelConnected ? undefined : 'Connect Vercel',
    actionRoute: vercelConnected ? undefined : '/integrations',
  });

  const passed = items.filter((i) => i.status === 'pass').length;
  const warnings = items.filter((i) => i.status === 'warn').length;
  const failed = items.filter((i) => i.status === 'fail').length;
  const total = items.length;
  const score = total > 0 ? Math.round(((passed + warnings * 0.5) / total) * 100) : 0;

  return {
    score,
    passed,
    warnings,
    failed,
    total,
    readyToShip: failed === 0 && vercelConnected && hasFiles && hasEntry,
    items,
  };
}

export function buildAutoFixPromptFromReadiness(items: ReadinessCheckItem[]): string | null {
  const actionable = items.filter((i) => i.aiFixable && i.status !== 'pass');
  if (actionable.length === 0) return null;
  const lines = actionable.map((i) => `- [${i.status.toUpperCase()}] ${i.title}: ${i.detail}`);
  return `Fix these production readiness issues before deployment and return complete updated files:\n\n${lines.join('\n')}`;
}
