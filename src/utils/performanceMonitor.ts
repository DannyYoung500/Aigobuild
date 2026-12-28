import type { ProjectFile } from '../types';

export interface PerfFinding {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  file?: string;
  recommendation: string;
}

export interface PerformanceReport {
  score: number;
  totalBytes: number;
  htmlBytes: number;
  cssBytes: number;
  jsBytes: number;
  fileCount: number;
  externalResourceCount: number;
  imageCount: number;
  estimatedNodeCount: number;
  findings: PerfFinding[];
  ranAt: number;
}

export function analyzeProjectPerformance(files: ProjectFile[]): PerformanceReport {
  let htmlBytes = 0;
  let cssBytes = 0;
  let jsBytes = 0;
  let totalBytes = 0;
  let externalResourceCount = 0;
  let imageCount = 0;
  let estimatedNodeCount = 0;
  const findings: PerfFinding[] = [];

  for (const f of files) {
    const size = new TextEncoder().encode(f.content).byteLength;
    totalBytes += size;
    const lower = f.path.toLowerCase();

    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      htmlBytes += size;
      const nodes = f.content.match(/<[a-z][a-z0-9-]*\b/gi);
      estimatedNodeCount += nodes ? nodes.length : 0;

      const imgs = f.content.match(/<img\b[^>]*>/gi) ?? [];
      imageCount += imgs.length;
      const missingLazy = imgs.filter((tag) => !/\bloading=["']lazy["']/i.test(tag));
      if (missingLazy.length > 2) {
        findings.push({
          id: `lazy-${f.path}`,
          severity: 'medium',
          title: 'Images missing lazy loading',
          detail: `${missingLazy.length} image(s) in ${f.path} load eagerly on initial paint.`,
          file: f.path,
          recommendation: 'Add loading="lazy" to below-the-fold images.',
        });
      }

      const blockingScripts = f.content.match(/<script\b[^>]*\bsrc=["']https?:\/\/[^"']+["'](?![^>]*\b(defer|async)\b)[^>]*>/gi) ?? [];
      if (blockingScripts.length > 0) {
        findings.push({
          id: `blocking-${f.path}`,
          severity: 'high',
          title: 'Render-blocking external script',
          detail: `${blockingScripts.length} external script(s) in ${f.path} lack defer/async.`,
          file: f.path,
          recommendation: 'Add defer or async to external <script> tags so content paints faster.',
        });
      }

      const extLinks = f.content.match(/https?:\/\/[^\s"'<>)]+/gi) ?? [];
      externalResourceCount += extLinks.length;
    } else if (lower.endsWith('.css') || lower.endsWith('.scss')) {
      cssBytes += size;
      if (size > 80_000) {
        findings.push({
          id: `css-size-${f.path}`,
          severity: 'medium',
          title: 'Large stylesheet bundle',
          detail: `${f.path} is ${Math.round(size / 1024)} KB uncompressed.`,
          file: f.path,
          recommendation: 'Remove unused CSS selectors and split styles by route.',
        });
      }
    } else if (/\.(js|mjs|ts|tsx|jsx)$/.test(lower)) {
      jsBytes += size;
      if (size > 120_000) {
        findings.push({
          id: `js-size-${f.path}`,
          severity: 'high',
          title: 'Large JavaScript module',
          detail: `${f.path} is ${Math.round(size / 1024)} KB uncompressed.`,
          file: f.path,
          recommendation: 'Split large modules and lazy-load non-critical features.',
        });
      }
    }
  }

  if (totalBytes > 400_000) {
    findings.push({
      id: 'bundle-heavy',
      severity: 'high',
      title: 'Heavy total source weight',
      detail: `Project source files total ${Math.round(totalBytes / 1024)} KB before minification.`,
      recommendation: 'Compress assets, remove unused scripts, and inline only critical CSS.',
    });
  }

  if (estimatedNodeCount > 900) {
    findings.push({
      id: 'dom-heavy',
      severity: 'medium',
      title: 'Large estimated DOM tree',
      detail: `Approximately ${estimatedNodeCount} HTML element tags found across entry pages.`,
      recommendation: 'Paginate or virtualize long lists to keep scrolling smooth on Android phones.',
    });
  }

  if (files.length === 0) {
    findings.push({
      id: 'perf-empty',
      severity: 'low',
      title: 'No source files to audit',
      detail: 'Build or import a project to measure bundle weight and rendering hygiene.',
      recommendation: 'Generate an app in the AI Workspace or import a ZIP project.',
    });
  }

  const penalty = findings.reduce(
    (sum, item) => sum + (item.severity === 'high' ? 18 : item.severity === 'medium' ? 8 : 0),
    0
  );
  const score = files.length === 0 ? 0 : Math.max(0, Math.min(100, 100 - penalty));

  return {
    score,
    totalBytes,
    htmlBytes,
    cssBytes,
    jsBytes,
    fileCount: files.length,
    externalResourceCount,
    imageCount,
    estimatedNodeCount,
    findings,
    ranAt: Date.now(),
  };
}
