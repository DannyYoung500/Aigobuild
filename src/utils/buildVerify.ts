import type { ProjectFile } from '../types';
import { runStaticProjectTests, type ProjectTestCheck } from './projectTester';

export interface BuildRuntimeIssue {
  kind: 'runtime' | 'console';
  message: string;
  line: number | null;
}

export interface BuildVerificationReport {
  status: 'passed' | 'warnings' | 'failed';
  passedCount: number;
  warningCount: number;
  failedCount: number;
  checks: ProjectTestCheck[];
  runtimeIssues: BuildRuntimeIssue[];
  fixPrompt: string;
  summary: string;
  checkedAt: number;
}

export function createBuildVerificationReport(
  files: ProjectFile[],
  runtimeIssues: BuildRuntimeIssue[] = []
): BuildVerificationReport {
  const staticRun = runStaticProjectTests(files);
  const passedCount = staticRun.passed;
  const warningCount = staticRun.warnings;
  const failedCount = staticRun.failed + runtimeIssues.length;

  const status: BuildVerificationReport['status'] =
    failedCount > 0 ? 'failed' : warningCount > 0 ? 'warnings' : 'passed';

  const errorLines: string[] = [];
  for (const check of staticRun.checks) {
    if (check.status === 'fail') {
      errorLines.push(
        `- [${check.category}] ${check.title}: ${check.detail}${check.file ? ` (${check.file})` : ''}`
      );
    }
  }
  for (const rt of runtimeIssues) {
    errorLines.push(`- [${rt.kind}${rt.line ? `:${rt.line}` : ''}] ${rt.message}`);
  }

  const warningLines = staticRun.checks
    .filter((c) => c.status === 'warn')
    .map((c) => `- [${c.category}] ${c.title}: ${c.detail}${c.file ? ` (${c.file})` : ''}`);

  const fixPrompt =
    errorLines.length > 0
      ? `Fix the following automated build check failures:\n\n${errorLines.join('\n')}${
          warningLines.length > 0 ? `\n\nAlso resolve these warnings if safe:\n${warningLines.join('\n')}` : ''
        }\n\nReturn complete updated files.`
      : warningLines.length > 0
        ? `Address the following automated check warnings to harden the app:\n\n${warningLines.join('\n')}\n\nReturn complete updated files.`
        : '';

  const summary =
    status === 'passed'
      ? `All ${passedCount} automated checks passed with zero errors.`
      : status === 'warnings'
        ? `${passedCount} checks passed with ${warningCount} warning${warningCount === 1 ? '' : 's'}.`
        : `${failedCount} issue${failedCount === 1 ? '' : 's'} detected (${staticRun.failed} static, ${runtimeIssues.length} runtime).`;

  return {
    status,
    passedCount,
    warningCount,
    failedCount,
    checks: staticRun.checks,
    runtimeIssues,
    fixPrompt,
    summary,
    checkedAt: Date.now(),
  };
}

export function mergeRuntimeIssuesIntoReport(
  report: BuildVerificationReport | null,
  files: ProjectFile[],
  nextRuntimeIssues: BuildRuntimeIssue[]
): BuildVerificationReport {
  const existing = report?.runtimeIssues ?? [];
  const merged = [...existing];
  for (const issue of nextRuntimeIssues) {
    if (!merged.some((e) => e.kind === issue.kind && e.message === issue.message)) {
      merged.push(issue);
    }
  }
  return createBuildVerificationReport(files, merged);
}
