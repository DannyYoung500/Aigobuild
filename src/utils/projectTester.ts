import type { ProjectFile } from '../types';
import { analyzeProjectHealth } from './fileParser';
import { buildPreviewDocument } from './previewBuilder';

export type TestCategory =
  | 'build'
  | 'mobile'
  | 'links'
  | 'forms'
  | 'accessibility'
  | 'performance'
  | 'api';

export type TestStatus = 'pass' | 'warn' | 'fail';

export interface ProjectTestCheck {
  id: string;
  category: TestCategory;
  title: string;
  status: TestStatus;
  detail: string;
  file?: string;
  recommendation?: string;
}

export interface ProjectTestReport {
  ranAt: number;
  passed: number;
  warnings: number;
  failed: number;
  checks: ProjectTestCheck[];
}

export function runStaticProjectTests(files: ProjectFile[], entryFile = 'index.html'): ProjectTestReport {
  const checks: ProjectTestCheck[] = [];
  const add = (check: ProjectTestCheck) => checks.push(check);

  if (files.length === 0) {
    add({
      id: 'build-empty',
      category: 'build',
      title: 'Project contains source files',
      status: 'fail',
      detail: 'No files exist in this project yet.',
      recommendation: 'Generate an app in Build mode or start from a template.',
    });
    return summarize(checks);
  }

  // 1. Build validation
  const built = buildPreviewDocument(files, entryFile);
  add({
    id: 'build-entry',
    category: 'build',
    title: 'HTML entry document exists',
    status: built.hasEntry ? 'pass' : 'fail',
    detail: built.hasEntry
      ? `Found runnable entry file (${entryFile}).`
      : `Entry file "${entryFile}" is missing.`,
    file: entryFile,
    recommendation: built.hasEntry ? undefined : 'Create an index.html file as the application entry.',
  });

  add({
    id: 'build-missing-assets',
    category: 'build',
    title: 'All referenced local assets exist',
    status: built.missingRefs.length === 0 ? 'pass' : 'fail',
    detail:
      built.missingRefs.length === 0
        ? 'No broken local CSS or JavaScript imports found.'
        : `Missing asset references: ${built.missingRefs.join(', ')}`,
    recommendation:
      built.missingRefs.length === 0
        ? undefined
        : 'Create the missing files or update the <link>/<script> paths.',
  });

  const healthIssues = analyzeProjectHealth(files);
  const syntaxErrors = healthIssues.filter((h) => h.severity === 'error');
  add({
    id: 'build-syntax',
    category: 'build',
    title: 'Source syntax & structure validation',
    status: syntaxErrors.length === 0 ? 'pass' : 'fail',
    detail:
      syntaxErrors.length === 0
        ? `Validated ${files.length} project file(s) with zero syntax errors.`
        : syntaxErrors.map((e) => `[${e.file}] ${e.message}`).join(' · '),
    recommendation: syntaxErrors.length === 0 ? undefined : 'Fix reported syntax errors before deploying.',
  });

  const htmlFiles = files.filter((f) => /\.html?$/i.test(f.path));
  const cssFiles = files.filter((f) => /\.css$/i.test(f.path));
  const jsFiles = files.filter((f) => /\.(js|mjs|ts|tsx|jsx)$/i.test(f.path));
  const entryDoc = htmlFiles.find((f) => f.path === entryFile) ?? htmlFiles[0];

  // 2. Mobile responsiveness
  if (entryDoc) {
    const hasViewport = /<meta[^>]*name=["']viewport["'][^>]*width=device-width/i.test(entryDoc.content);
    add({
      id: 'mobile-viewport',
      category: 'mobile',
      title: 'Responsive viewport meta tag',
      status: hasViewport ? 'pass' : 'fail',
      detail: hasViewport
        ? 'Viewport meta tag configures mobile width properly.'
        : 'Missing <meta name="viewport" content="width=device-width, initial-scale=1">.',
      file: entryDoc.path,
      recommendation: hasViewport ? undefined : 'Add the viewport meta tag inside <head>.',
    });

    const combinedCss = cssFiles.map((f) => f.content).join('\n') + '\n' + entryDoc.content;
    const hasResponsiveRules = /@media\s*\(|grid-template-columns|flex-wrap|clamp\(|max-width:\s*100%/i.test(
      combinedCss
    );
    add({
      id: 'mobile-media-queries',
      category: 'mobile',
      title: 'Responsive layout rules detected',
      status: hasResponsiveRules ? 'pass' : 'warn',
      detail: hasResponsiveRules
        ? 'Styles use responsive techniques (media queries, flex/grid wrapping, or fluid widths).'
        : 'No media queries or fluid grid/flex rules detected.',
      recommendation: hasResponsiveRules
        ? undefined
        : 'Add @media (max-width: 768px) rules to prevent mobile crowding or horizontal overflow.',
    });

    // 3. Links detection
    const deadLinks = entryDoc.content.match(/<a\b[^>]*href=["'](#|)["'][^>]*>/gi) ?? [];
    const localHrefs = Array.from(
      entryDoc.content.matchAll(/<a\b[^>]*href=["'](\.\/[^"'#]+)["']/gi)
    ).map((m) => m[1].replace(/^\.\//, ''));
    const filePaths = new Set(files.map((f) => f.path));
    const missingLinks = localHrefs.filter((href) => !filePaths.has(href));

    add({
      id: 'links-dead',
      category: 'links',
      title: 'Anchor & internal link hygiene',
      status: missingLinks.length > 0 ? 'fail' : deadLinks.length > 0 ? 'warn' : 'pass',
      detail:
        missingLinks.length > 0
          ? `Broken internal links: ${missingLinks.join(', ')}`
          : deadLinks.length > 0
          ? `Found ${deadLinks.length} empty or "#" placeholder link(s).`
          : 'No dead or broken internal links found.',
      file: entryDoc.path,
      recommendation:
        missingLinks.length > 0 || deadLinks.length > 0
          ? 'Connect links to real sections, routes, or actions.'
          : undefined,
    });

    // 4. Form checks
    const formMatches = entryDoc.content.match(/<form\b[\s\S]*?<\/form>/gi) ?? [];
    if (formMatches.length === 0) {
      add({
        id: 'forms-none',
        category: 'forms',
        title: 'Form controls & submission',
        status: 'pass',
        detail: 'No HTML <form> blocks to validate in this entry file.',
      });
    } else {
      const missingSubmit = formMatches.some(
        (fm) => !/<button[^>]*type=["']submit["']|<input[^>]*type=["']submit["']|<button(?![^>]*type=)/i.test(fm)
      );
      add({
        id: 'forms-submit',
        category: 'forms',
        title: 'Forms include a submit control',
        status: missingSubmit ? 'warn' : 'pass',
        detail: missingSubmit
          ? 'At least one form has no obvious submit button.'
          : `All ${formMatches.length} form(s) provide a submit control.`,
        file: entryDoc.path,
        recommendation: missingSubmit ? 'Add <button type="submit"> inside each form.' : undefined,
      });
    }

    // 5. Accessibility checks
    const hasLang = /<html[^>]*\blang=["'][a-z]{2}/i.test(entryDoc.content);
    add({
      id: 'a11y-lang',
      category: 'accessibility',
      title: 'Document language attribute',
      status: hasLang ? 'pass' : 'warn',
      detail: hasLang ? '<html> declares a language attribute.' : 'Missing lang attribute on <html>.',
      file: entryDoc.path,
      recommendation: hasLang ? undefined : 'Add lang="en" to the root <html> element.',
    });

    const imgs = entryDoc.content.match(/<img\b[^>]*>/gi) ?? [];
    const imgsMissingAlt = imgs.filter((tag) => !/\balt\s*=/i.test(tag));
    add({
      id: 'a11y-img-alt',
      category: 'accessibility',
      title: 'Image alt text coverage',
      status: imgsMissingAlt.length === 0 ? 'pass' : 'warn',
      detail:
        imgsMissingAlt.length === 0
          ? imgs.length === 0
            ? 'No <img> tags in entry HTML.'
            : `All ${imgs.length} image(s) include alt attributes.`
          : `${imgsMissingAlt.length} of ${imgs.length} <img> tag(s) are missing alt text.`,
      file: entryDoc.path,
      recommendation: imgsMissingAlt.length > 0 ? 'Add descriptive alt attributes to images.' : undefined,
    });

    const hasTitle = /<title>[^<]+<\/title>/i.test(entryDoc.content);
    const hasH1 = /<h1\b[^>]*>/i.test(entryDoc.content);
    add({
      id: 'a11y-landmarks',
      category: 'accessibility',
      title: 'Page title & primary heading',
      status: hasTitle && hasH1 ? 'pass' : 'warn',
      detail:
        hasTitle && hasH1
          ? 'Document includes both <title> and <h1>.'
          : `${!hasTitle ? 'Missing <title>. ' : ''}${!hasH1 ? 'Missing <h1> heading.' : ''}`.trim(),
      file: entryDoc.path,
      recommendation: hasTitle && hasH1 ? undefined : 'Add a descriptive <title> and a single top-level <h1>.',
    });
  }

  // 6. Performance checks
  const totalBytes = files.reduce((sum, f) => sum + f.content.length, 0);
  add({
    id: 'perf-bundle-size',
    category: 'performance',
    title: 'Project source payload weight',
    status: totalBytes < 300_000 ? 'pass' : totalBytes < 1_000_000 ? 'warn' : 'fail',
    detail: `Total source weight is ${(totalBytes / 1024).toFixed(1)} KB across ${files.length} file(s).`,
    recommendation:
      totalBytes >= 300_000 ? 'Consider removing embedded base64 assets or splitting large files.' : undefined,
  });

  // 7. API error-handling checks
  const filesWithFetch = jsFiles.filter((f) => /\bfetch\s*\(/.test(f.content));
  const unhandledFetch = filesWithFetch.filter(
    (f) => !/\.catch\s*\(|\btry\s*\{/.test(f.content)
  );
  add({
    id: 'api-error-handling',
    category: 'api',
    title: 'Network request error handling',
    status: unhandledFetch.length === 0 ? 'pass' : 'warn',
    detail:
      filesWithFetch.length === 0
        ? 'No fetch() calls detected in script files.'
        : unhandledFetch.length === 0
        ? `All ${filesWithFetch.length} file(s) calling fetch() include try/catch or .catch() handling.`
        : `Missing error handling around fetch() in: ${unhandledFetch.map((f) => f.path).join(', ')}`,
    recommendation:
      unhandledFetch.length > 0
        ? 'Wrap fetch() calls in try/catch and check response.ok before parsing JSON.'
        : undefined,
  });

  return summarize(checks);
}

function summarize(checks: ProjectTestCheck[]): ProjectTestReport {
  return {
    ranAt: Date.now(),
    passed: checks.filter((c) => c.status === 'pass').length,
    warnings: checks.filter((c) => c.status === 'warn').length,
    failed: checks.filter((c) => c.status === 'fail').length,
    checks,
  };
}
