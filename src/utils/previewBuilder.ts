import type { ProjectFile } from '../types';
import { sanitizeFilePath } from './fileParser';

const PREVIEW_ERROR_BRIDGE = `
<script>
(function() {
  function report(kind, message, line) {
    try {
      window.parent.postMessage({ source: 'aigobuild-preview', kind: kind, message: String(message || 'Unknown error'), line: line || null }, '*');
    } catch (_) {}
  }
  window.addEventListener('error', function(e) {
    report('runtime', e.message || (e.target && e.target.tagName ? 'Failed to load ' + e.target.tagName : 'Runtime error'), e.lineno);
  }, true);
  window.addEventListener('unhandledrejection', function(e) {
    report('runtime', (e.reason && e.reason.message) || String(e.reason || 'Unhandled promise rejection'), null);
  });
})();
</script>`;

function escapeInlineScript(code: string): string {
  return code.replace(/<\/script>/gi, '<\\/script>');
}

function escapeInlineStyle(css: string): string {
  return css.replace(/<\/style>/gi, '<\\/style>');
}

export function buildPreviewDocument(files: ProjectFile[], entryPath = 'index.html'): {
  html: string;
  missingRefs: string[];
  hasEntry: boolean;
} {
  const fileMap = new Map<string, ProjectFile>();
  for (const file of files) {
    const safe = sanitizeFilePath(file.path);
    if (safe) fileMap.set(safe, file);
  }

  const entry =
    fileMap.get(entryPath) ||
    fileMap.get('index.html') ||
    files.find((f) => f.path.endsWith('.html'));

  if (!entry) {
    return {
      hasEntry: false,
      missingRefs: [entryPath],
      html: `<!doctype html><html><head><meta charset="utf-8"><style>
        body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#09090b;color:#a1a1aa;padding:24px;box-sizing:border-box}
        .box{max-width:420px;border:1px solid #27272a;border-radius:12px;padding:24px;background:#111113}
        h1{margin:0 0 8px;color:#fafafa;font-size:16px;font-weight:600}
        p{margin:0;font-size:13px;line-height:1.5}
      </style></head><body><div class="box"><h1>No HTML entry file</h1><p>Create an <code>index.html</code> file or run Build mode to render a live preview.</p></div></body></html>`,
    };
  }

  const missingRefs: string[] = [];
  let html = entry.content;

  // Inline local stylesheets (<link rel="stylesheet" href="./styles.css">)
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (fullMatch, rawHref: string) => {
      if (/^https?:\/\//i.test(rawHref) || rawHref.startsWith('//') || rawHref.startsWith('data:')) {
        return fullMatch;
      }
      const ref = sanitizeFilePath(rawHref);
      if (ref && fileMap.has(ref)) {
        return `<style data-source="${ref}">\n${escapeInlineStyle(fileMap.get(ref)!.content)}\n</style>`;
      }
      if (ref) missingRefs.push(ref);
      return fullMatch;
    }
  );

  // Also handle reversed attribute order: href before rel
  html = html.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']stylesheet["'][^>]*\/?>/gi,
    (fullMatch, rawHref: string) => {
      if (/^https?:\/\//i.test(rawHref) || rawHref.startsWith('//') || rawHref.startsWith('data:')) {
        return fullMatch;
      }
      const ref = sanitizeFilePath(rawHref);
      if (ref && fileMap.has(ref)) {
        return `<style data-source="${ref}">\n${escapeInlineStyle(fileMap.get(ref)!.content)}\n</style>`;
      }
      if (ref && !missingRefs.includes(ref)) missingRefs.push(ref);
      return fullMatch;
    }
  );

  // Inline local scripts (<script src="./app.js"></script>)
  html = html.replace(
    /<script\b([^>]*?)src=["']([^"']+)["']([^>]*)><\/script>/gi,
    (fullMatch, pre: string, rawSrc: string, post: string) => {
      if (/^https?:\/\//i.test(rawSrc) || rawSrc.startsWith('//') || rawSrc.startsWith('data:')) {
        return fullMatch;
      }
      const ref = sanitizeFilePath(rawSrc);
      if (ref && fileMap.has(ref)) {
        const isModule = /\btype=["']module["']/i.test(pre + post);
        const typeAttr = isModule ? ' type="module"' : '';
        return `<script${typeAttr} data-source="${ref}">\n${escapeInlineScript(fileMap.get(ref)!.content)}\n</script>`;
      }
      if (ref && !missingRefs.includes(ref)) missingRefs.push(ref);
      return fullMatch;
    }
  );

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${PREVIEW_ERROR_BRIDGE}`);
  } else {
    html = `${PREVIEW_ERROR_BRIDGE}\n${html}`;
  }

  return {
    html,
    missingRefs,
    hasEntry: true,
  };
}
