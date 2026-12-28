import type { ProjectFile } from '../types';
import { sanitizeFilePath } from './fileParser';

const PREVIEW_ERROR_BRIDGE = `
<script>
(function() {
  function post(payload) {
    try {
      window.parent.postMessage(Object.assign({ source: 'aigobuild-preview' }, payload), '*');
    } catch (_) {}
  }
  function report(kind, message, line) {
    post({ kind: kind, message: String(message || 'Unknown error'), line: line || null });
  }
  function formatArg(arg) {
    if (arg && typeof arg === 'object' && arg.message) return arg.message;
    try { return typeof arg === 'string' ? arg : JSON.stringify(arg); } catch (_) { return String(arg); }
  }
  var origErr = console.error;
  console.error = function() {
    try {
      var parts = Array.prototype.slice.call(arguments).map(formatArg).join(' ');
      report('console', parts || 'console.error triggered', null);
    } catch (_) {}
    if (origErr) origErr.apply(console, arguments);
  };
  window.addEventListener('error', function(e) {
    report('runtime', e.message || (e.target && e.target.tagName ? 'Failed to load ' + e.target.tagName : 'Runtime error'), e.lineno);
  }, true);
  window.addEventListener('unhandledrejection', function(e) {
    report('runtime', (e.reason && e.reason.message) || String(e.reason || 'Unhandled promise rejection'), null);
  });

  // Notify parent when live preview DOM is ready
  function notifyReady() {
    try {
      post({
        kind: 'ready',
        width: window.innerWidth || 1280,
        height: Math.max(window.innerHeight || 720, document.documentElement ? document.documentElement.scrollHeight : 720),
        title: document.title || '',
      });
    } catch (_) {}
  }
  if (document.readyState === 'complete') {
    setTimeout(notifyReady, 60);
  } else {
    window.addEventListener('load', function() { setTimeout(notifyReady, 80); });
  }

  // Element inspector state
  var inspectEnabled = false;
  var highlightEl = null;
  function ensureHighlight() {
    if (highlightEl) return highlightEl;
    highlightEl = document.createElement('div');
    highlightEl.setAttribute('data-aigobuild-overlay', 'true');
    highlightEl.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #09090b;box-shadow:0 0 0 1px rgba(255,255,255,0.9), inset 0 0 0 1px rgba(255,255,255,0.65);background:rgba(24,24,27,0.08);display:none;box-sizing:border-box;';
    if (document.body) document.body.appendChild(highlightEl);
    return highlightEl;
  }
  function buildSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var parts = [];
    var curr = el;
    var depth = 0;
    while (curr && curr.nodeType === 1 && depth < 4) {
      var seg = curr.tagName.toLowerCase();
      if (curr.classList && curr.classList.length > 0) {
        seg += '.' + Array.prototype.slice.call(curr.classList, 0, 2).join('.');
      }
      if (curr.parentElement) {
        var siblings = Array.prototype.filter.call(curr.parentElement.children, function(c) { return c.tagName === curr.tagName; });
        if (siblings.length > 1) {
          seg += ':nth-of-type(' + (siblings.indexOf(curr) + 1) + ')';
        }
      }
      parts.unshift(seg);
      if (curr.id) break;
      curr = curr.parentElement;
      depth++;
    }
    return parts.join(' > ');
  }
  document.addEventListener('mousemove', function(e) {
    if (!inspectEnabled) return;
    var t = e.target;
    if (!t || t === highlightEl || t === document.documentElement || t === document.body) return;
    var r = t.getBoundingClientRect();
    var h = ensureHighlight();
    h.style.display = 'block';
    h.style.left = r.left + 'px';
    h.style.top = r.top + 'px';
    h.style.width = r.width + 'px';
    h.style.height = r.height + 'px';
  }, true);
  document.addEventListener('click', function(e) {
    if (!inspectEnabled) return;
    var t = e.target;
    if (!t || t === highlightEl) return;
    e.preventDefault();
    e.stopPropagation();
    inspectEnabled = false;
    if (highlightEl) highlightEl.style.display = 'none';
    var r = t.getBoundingClientRect();
    var cs = window.getComputedStyle(t);
    post({
      kind: 'element-selected',
      element: {
        tag: t.tagName.toLowerCase(),
        selector: buildSelector(t),
        id: t.id || '',
        className: typeof t.className === 'string' ? t.className.slice(0, 140) : '',
        text: (t.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 160),
        isLeafText: t.children.length === 0,
        src: t.tagName.toLowerCase() === 'img' ? (t.getAttribute('src') || t.currentSrc || '') : '',
        alt: t.tagName.toLowerCase() === 'img' ? (t.getAttribute('alt') || '') : '',
        rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
        styles: {
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          fontSize: cs.fontSize,
          fontFamily: cs.fontFamily.slice(0, 60),
          fontWeight: cs.fontWeight,
          lineHeight: cs.lineHeight,
          letterSpacing: cs.letterSpacing,
          textAlign: cs.textAlign,
          padding: cs.padding,
          margin: cs.margin,
          borderRadius: cs.borderRadius,
          display: cs.display,
          flexDirection: cs.flexDirection,
          justifyContent: cs.justifyContent,
          alignItems: cs.alignItems,
          gap: cs.gap,
          objectFit: cs.objectFit,
        },
      },
    });
  }, true);

  window.addEventListener('message', function(e) {
    var msg = e.data;
    if (!msg || msg.target !== 'aigobuild-preview-bridge') return;
    if (msg.type === 'inspect-toggle') {
      inspectEnabled = Boolean(msg.enabled);
      if (!inspectEnabled && highlightEl) highlightEl.style.display = 'none';
      document.documentElement.style.cursor = inspectEnabled ? 'crosshair' : '';
      post({ kind: 'inspect-state', enabled: inspectEnabled });
    } else if (msg.type === 'live-patch' && msg.selector) {
      try {
        var target = document.querySelector(msg.selector);
        if (target) {
          if (msg.styles && typeof msg.styles === 'object') {
            var keys = ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'fontFamily', 'lineHeight', 'letterSpacing', 'textAlign', 'padding', 'margin', 'borderRadius', 'display', 'flexDirection', 'justifyContent', 'alignItems', 'gap', 'objectFit'];
            for (var k = 0; k < keys.length; k++) {
              var prop = keys[k];
              if (typeof msg.styles[prop] === 'string' && msg.styles[prop].trim()) {
                target.style.setProperty(
                  prop.replace(/[A-Z]/g, function(ch) { return '-' + ch.toLowerCase(); }),
                  msg.styles[prop].trim(),
                  'important'
                );
              }
            }
          }
          if (typeof msg.text === 'string' && target.children.length === 0) {
            target.textContent = msg.text;
          }
          if (target.tagName.toLowerCase() === 'img') {
            if (typeof msg.src === 'string' && msg.src.trim()) target.setAttribute('src', msg.src.trim());
            if (typeof msg.alt === 'string') target.setAttribute('alt', msg.alt);
          }
          var nr = target.getBoundingClientRect();
          var nh = ensureHighlight();
          nh.style.display = 'block';
          nh.style.left = nr.left + 'px';
          nh.style.top = nr.top + 'px';
          nh.style.width = nr.width + 'px';
          nh.style.height = nr.height + 'px';
        }
      } catch (_) {}
    } else if (msg.type === 'clear-highlight') {
      if (highlightEl) highlightEl.style.display = 'none';
    } else if (msg.type === 'capture-request') {
      try {
        if (highlightEl) highlightEl.style.display = 'none';
        var clone = document.documentElement.cloneNode(true);
        var overlays = clone.querySelectorAll('[data-aigobuild-overlay]');
        for (var i = 0; i < overlays.length; i++) overlays[i].remove();
        var bodyBg = document.body ? window.getComputedStyle(document.body).backgroundColor : '#ffffff';
        var htmlBg = window.getComputedStyle(document.documentElement).backgroundColor;
        var bg = (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent') ? bodyBg : (htmlBg || '#ffffff');
        post({
          kind: 'dom-snapshot',
          requestId: msg.requestId || '',
          html: clone.outerHTML,
          backgroundColor: bg,
          viewportWidth: window.innerWidth || 1280,
          viewportHeight: window.innerHeight || 720,
          scrollHeight: document.documentElement ? document.documentElement.scrollHeight : 720,
          scrollY: Math.round(window.scrollY || 0),
        });
      } catch (err) {
        post({ kind: 'capture-error', requestId: msg.requestId || '', message: String(err && err.message || 'Could not capture preview DOM') });
      }
    }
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
