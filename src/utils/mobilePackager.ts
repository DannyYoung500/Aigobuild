import type { ProjectFile } from '../types';
import { encodeFileId } from './fileParser';

export interface MobileAuditCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface MobileReadinessReport {
  score: number;
  checks: MobileAuditCheck[];
}

export interface MobileManifestOptions {
  name: string;
  shortName: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
  display: 'standalone' | 'minimal-ui' | 'fullscreen';
}

export function auditMobileReadiness(files: ProjectFile[], entryFile = 'index.html'): MobileReadinessReport {
  const entry =
    files.find((f) => f.path === entryFile) ||
    files.find((f) => f.path === 'index.html') ||
    files.find((f) => f.path.toLowerCase().endsWith('.html'));
  const html = entry?.content || '';
  const allCss = files
    .filter((f) => f.path.endsWith('.css'))
    .map((f) => f.content)
    .join('\n') + '\n' + html;

  const hasManifest = files.some((f) => f.path.toLowerCase().endsWith('manifest.json') || f.path.toLowerCase().endsWith('manifest.webmanifest'));
  const hasSw = files.some((f) => f.path.toLowerCase() === 'sw.js' || /serviceworker/i.test(f.content));

  const checks: MobileAuditCheck[] = [
    {
      id: 'viewport',
      label: 'Responsive viewport meta',
      passed: /name=["']viewport["']/i.test(html),
      detail: /name=["']viewport["']/i.test(html)
        ? 'Viewport scaling is configured for mobile screens.'
        : 'Add <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">.',
    },
    {
      id: 'theme-color',
      label: 'Mobile browser theme color',
      passed: /name=["']theme-color["']/i.test(html),
      detail: /name=["']theme-color["']/i.test(html)
        ? 'System status bar color is configured.'
        : 'Add <meta name="theme-color" content="#09090b"> for native-feeling chrome.',
    },
    {
      id: 'responsive-css',
      label: 'Fluid grid/flex or media queries',
      passed: /@media|display\s*:\s*(flex|grid)/i.test(allCss),
      detail: /@media|display\s*:\s*(flex|grid)/i.test(allCss)
        ? 'Responsive CSS rules are present.'
        : 'Add media queries or flex/grid rules so layouts adapt cleanly at 390px.',
    },
    {
      id: 'safe-area',
      label: 'Safe-area inset support',
      passed: /safe-area-inset/i.test(allCss),
      detail: /safe-area-inset/i.test(allCss)
        ? 'Notch and home-indicator safe areas are handled.'
        : 'Add env(safe-area-inset-*) padding for notched iOS/Android screens.',
    },
    {
      id: 'manifest',
      label: 'Web App Manifest (manifest.json)',
      passed: hasManifest,
      detail: hasManifest
        ? 'PWA manifest exists for home-screen installation.'
        : 'Generate manifest.json to enable Add to Home Screen & Capacitor wrapping.',
    },
    {
      id: 'service-worker',
      label: 'Offline service worker (sw.js)',
      passed: hasSw,
      detail: hasSw
        ? 'Service worker file detected for offline caching.'
        : 'Generate sw.js for reliable mobile startup and asset caching.',
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    score: Math.round((passedCount / checks.length) * 100),
    checks,
  };
}

export function buildMobilePackageFiles(
  existingFiles: ProjectFile[],
  options: MobileManifestOptions,
  entryFile = 'index.html'
): ProjectFile[] {
  const safeName = options.name.trim() || 'AigoBuild Mobile App';
  const safeShort = (options.shortName.trim() || safeName).slice(0, 24);
  const manifestJson = JSON.stringify(
    {
      name: safeName,
      short_name: safeShort,
      description: options.description.trim() || `${safeName} — installable mobile web app`,
      start_url: '/',
      display: options.display,
      background_color: options.backgroundColor || '#09090b',
      theme_color: options.themeColor || '#09090b',
      orientation: 'portrait-primary',
      icons: [],
    },
    null,
    2
  );

  const swJs = `const CACHE_NAME = 'aigobuild-mobile-v1';
const ASSETS = ['/', '/index.html', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
`;

  const mobileCss = `/* AigoBuild Mobile-Safe Layer */
html, body {
  overflow-x: hidden;
  -webkit-text-size-adjust: 100%;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
button, a, input, select, textarea {
  min-height: 44px;
  touch-action: manipulation;
}
`;

  const nextFiles = existingFiles.map((f) => ({ ...f }));
  const upsertFile = (path: string, language: string, content: string) => {
    const idx = nextFiles.findIndex((f) => f.path === path);
    const item: ProjectFile = {
      id: encodeFileId(path),
      path,
      language,
      content,
      updatedAt: Date.now(),
    };
    if (idx >= 0) nextFiles[idx] = item;
    else nextFiles.push(item);
  };

  upsertFile('manifest.json', 'json', manifestJson);
  upsertFile('sw.js', 'javascript', swJs);
  upsertFile('mobile.css', 'css', mobileCss);

  const entryIdx = nextFiles.findIndex((f) => f.path === entryFile || f.path === 'index.html');
  if (entryIdx >= 0) {
    let html = nextFiles[entryIdx].content;
    const tags: string[] = [];
    if (!/rel=["']manifest["']/i.test(html)) {
      tags.push('  <link rel="manifest" href="./manifest.json">');
    }
    if (!/name=["']theme-color["']/i.test(html)) {
      tags.push(`  <meta name="theme-color" content="${options.themeColor || '#09090b'}">`);
    }
    if (!/href=["']\.?\/?mobile\.css["']/i.test(html)) {
      tags.push('  <link rel="stylesheet" href="./mobile.css">');
    }
    if (tags.length > 0 && /<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${tags.join('\n')}\n</head>`);
    }
    if (!/serviceWorker\.register/i.test(html) && /<\/body>/i.test(html)) {
      html = html.replace(
        /<\/body>/i,
        `<script>if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('./sw.js').catch(function(){});});}</script>\n</body>`
      );
    }
    nextFiles[entryIdx] = { ...nextFiles[entryIdx], content: html, updatedAt: Date.now() };
  }

  return nextFiles.sort((a, b) => a.path.localeCompare(b.path));
}
