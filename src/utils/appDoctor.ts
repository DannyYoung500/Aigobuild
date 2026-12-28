import type { ProjectFile } from '../types';
import { runStaticProjectTests } from './projectTester';
import { scanProjectSecurity } from './securityScanner';

export type DoctorSeverity = 'critical' | 'warning' | 'info';

export interface DoctorIssue {
  id: string;
  category: 'build' | 'html' | 'mobile' | 'accessibility' | 'security' | 'links';
  severity: DoctorSeverity;
  title: string;
  detail: string;
  file?: string;
  autoFixable: boolean;
  fixLabel?: string;
}

export interface DoctorDiagnosis {
  score: number;
  ranAt: number;
  issues: DoctorIssue[];
  autoFixCount: number;
  aiFixPrompt: string;
}

export interface DoctorFixResult {
  files: ProjectFile[];
  fixedCount: number;
  appliedFixes: string[];
}

export function diagnoseProject(files: ProjectFile[], entryFile = 'index.html'): DoctorDiagnosis {
  const issues: DoctorIssue[] = [];
  const staticReport = runStaticProjectTests(files, entryFile);
  const securityReport = scanProjectSecurity(files);

  const entry =
    files.find((f) => f.path === entryFile) ||
    files.find((f) => f.path === 'index.html') ||
    files.find((f) => f.path.toLowerCase().endsWith('.html'));

  if (!entry) {
    issues.push({
      id: 'missing-entry-html',
      category: 'build',
      severity: 'critical',
      title: 'Missing HTML entry file',
      detail: 'No index.html or HTML entry page exists in this project.',
      autoFixable: true,
      fixLabel: 'Scaffold index.html',
    });
  } else {
    const html = entry.content;
    if (!/<meta\s+[^>]*charset=/i.test(html)) {
      issues.push({
        id: 'missing-charset',
        category: 'html',
        severity: 'warning',
        title: 'Missing UTF-8 charset declaration',
        detail: `${entry.path} does not declare <meta charset="utf-8">.`,
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add charset meta',
      });
    }
    if (!/<meta\s+[^>]*name=["']viewport["']/i.test(html)) {
      issues.push({
        id: 'missing-viewport',
        category: 'mobile',
        severity: 'critical',
        title: 'Missing mobile viewport meta tag',
        detail: `${entry.path} may render zoomed out on mobile devices without viewport meta.`,
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add viewport meta',
      });
    }
    if (!/<html\b[^>]*\blang=/i.test(html)) {
      issues.push({
        id: 'missing-lang',
        category: 'accessibility',
        severity: 'warning',
        title: 'Missing document lang attribute',
        detail: `Adding lang="en" to <html> improves screen reader accuracy.`,
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add lang="en"',
      });
    }
    if (!/<title>[^<]+<\/title>/i.test(html)) {
      issues.push({
        id: 'missing-title',
        category: 'html',
        severity: 'warning',
        title: 'Missing page <title>',
        detail: `${entry.path} has no readable document title.`,
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add default title',
      });
    }
    if (/<a\b[^>]*target=["']_blank["'](?![^>]*\brel=)[^>]*>/i.test(html)) {
      issues.push({
        id: 'unsafe-blank-links',
        category: 'security',
        severity: 'warning',
        title: 'External links missing rel="noopener noreferrer"',
        detail: 'Links opening in a new tab should include rel="noopener noreferrer".',
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add rel="noopener noreferrer"',
      });
    }
    if (/<img\b(?![^>]*\balt=)[^>]*>/i.test(html)) {
      issues.push({
        id: 'missing-img-alt',
        category: 'accessibility',
        severity: 'warning',
        title: 'Image missing alt attribute',
        detail: 'One or more <img> tags omit an alt attribute.',
        file: entry.path,
        autoFixable: true,
        fixLabel: 'Add empty alt fallback',
      });
    }
  }

  for (const check of staticReport.checks) {
    if (check.status === 'pass') continue;
    if (issues.some((i) => i.title.toLowerCase().includes(check.title.toLowerCase().slice(0, 14)))) continue;
    issues.push({
      id: `static-${check.id}`,
      category:
        check.category === 'mobile'
          ? 'mobile'
          : check.category === 'links'
            ? 'links'
            : check.category === 'accessibility'
              ? 'accessibility'
              : 'build',
      severity: check.status === 'fail' ? 'critical' : 'warning',
      title: check.title,
      detail: check.detail,
      file: check.file,
      autoFixable: false,
    });
  }

  for (const finding of securityReport.findings) {
    if (finding.severity === 'low') continue;
    issues.push({
      id: `sec-${finding.id}`,
      category: 'security',
      severity: finding.severity === 'critical' || finding.severity === 'high' ? 'critical' : 'warning',
      title: finding.title,
      detail: `${finding.remediation}${finding.file ? ` (${finding.file}:${finding.line})` : ''}`,
      file: finding.file,
      autoFixable: false,
    });
  }

  const penalty = issues.reduce(
    (sum, item) => sum + (item.severity === 'critical' ? 18 : item.severity === 'warning' ? 6 : 2),
    0
  );
  const score = Math.max(0, Math.min(100, 100 - penalty));
  const autoFixCount = issues.filter((i) => i.autoFixable).length;

  const aiFixPrompt =
    issues.length > 0
      ? [
          'Fix the following issues detected by AigoBuild App Doctor:',
          '',
          ...issues.map(
            (i) =>
              `- [${i.severity.toUpperCase()} / ${i.category}] ${i.title}: ${i.detail}${i.file ? ` (${i.file})` : ''}`
          ),
          '',
          'Return complete corrected project files.',
        ].join('\n')
      : '';

  return {
    score,
    ranAt: Date.now(),
    issues,
    autoFixCount,
    aiFixPrompt,
  };
}

export function applyDoctorAutoFixes(
  files: ProjectFile[],
  projectName = 'AigoBuild App',
  entryFile = 'index.html'
): DoctorFixResult {
  const appliedFixes: string[] = [];
  const nextFiles = files.map((f) => ({ ...f }));
  let idx = nextFiles.findIndex((f) => f.path === entryFile || f.path === 'index.html');
  if (idx === -1) {
    idx = nextFiles.findIndex((f) => f.path.toLowerCase().endsWith('.html'));
  }

  if (idx === -1) {
    const scaffold = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${projectName.replace(/[<>]/g, '')}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #fafafa; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box; }
    main { max-width: 520px; width: 100%; border: 1px solid #27272a; border-radius: 16px; padding: 32px; background: #111113; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { margin: 0; color: #a1a1aa; line-height: 1.5; }
  </style>
</head>
<body>
  <main>
    <h1>${projectName.replace(/[<>]/g, '')}</h1>
    <p>Scaffolded by App Doctor. Ask the AI builder to add your sections and functionality.</p>
  </main>
</body>
</html>`;
    nextFiles.unshift({
      id: 'index_html',
      path: 'index.html',
      language: 'html',
      content: scaffold,
      updatedAt: Date.now(),
    });
    appliedFixes.push('Scaffolded responsive index.html');
    return { files: nextFiles, fixedCount: appliedFixes.length, appliedFixes };
  }

  let html = nextFiles[idx].content;

  if (!/<html\b[^>]*\blang=/i.test(html) && /<html\b/i.test(html)) {
    html = html.replace(/<html\b/i, '<html lang="en"');
    appliedFixes.push('Added lang="en" to <html>');
  }

  const headInserts: string[] = [];
  if (!/<meta\s+[^>]*charset=/i.test(html)) {
    headInserts.push('  <meta charset="utf-8">');
    appliedFixes.push('Added UTF-8 charset meta tag');
  }
  if (!/<meta\s+[^>]*name=["']viewport["']/i.test(html)) {
    headInserts.push('  <meta name="viewport" content="width=device-width, initial-scale=1">');
    appliedFixes.push('Added responsive viewport meta tag');
  }
  if (!/<title>[^<]+<\/title>/i.test(html)) {
    headInserts.push(`  <title>${projectName.replace(/[<>]/g, '')}</title>`);
    appliedFixes.push('Added document <title>');
  }

  if (headInserts.length > 0) {
    if (/<head[^>]*>/i.test(html)) {
      html = html.replace(/<head[^>]*>/i, (head) => `${head}\n${headInserts.join('\n')}`);
    } else {
      html = `<!doctype html>\n<html lang="en">\n<head>\n${headInserts.join('\n')}\n</head>\n<body>\n${html}\n</body>\n</html>`;
    }
  }

  const blankFixed = html.replace(
    /<a\b([^>]*target=["']_blank["'])(?![^>]*\brel=)([^>]*)>/gi,
    '<a$1 rel="noopener noreferrer"$2>'
  );
  if (blankFixed !== html) {
    html = blankFixed;
    appliedFixes.push('Added rel="noopener noreferrer" to target="_blank" links');
  }

  const altFixed = html.replace(/<img\b(?![^>]*\balt=)([^>]*)>/gi, '<img alt=""$1>');
  if (altFixed !== html) {
    html = altFixed;
    appliedFixes.push('Added fallback alt="" attributes to images missing alt');
  }

  if (appliedFixes.length > 0) {
    nextFiles[idx] = { ...nextFiles[idx], content: html, updatedAt: Date.now() };
  }

  return { files: nextFiles, fixedCount: appliedFixes.length, appliedFixes };
}
