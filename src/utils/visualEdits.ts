import type { ProjectFile } from '../types';
import { sanitizeFilePath } from './fileParser';

export interface ElementStylePatch {
  color?: string;
  backgroundColor?: string;
  fontSize?: string;
  fontWeight?: string;
  fontFamily?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: string;
  padding?: string;
  margin?: string;
  borderRadius?: string;
  display?: string;
  flexDirection?: string;
  justifyContent?: string;
  alignItems?: string;
  gap?: string;
  objectFit?: string;
}

export interface VisualElementEdit {
  selector: string;
  tag: string;
  id?: string;
  originalText?: string;
  newText?: string;
  isLeafText?: boolean;
  originalSrc?: string;
  newSrc?: string;
  newAlt?: string;
  styles: ElementStylePatch;
}

export interface VisualEditApplyResult {
  files: ProjectFile[];
  updatedPath: string | null;
  textUpdated: boolean;
  imageUpdated: boolean;
  stylesUpdated: boolean;
  warning: string | null;
}

const STYLE_BLOCK_ATTR = 'data-aigobuild-edits="true"';
const STYLE_BLOCK_RE =
  /<style\b[^>]*data-aigobuild-edits=["']true["'][^>]*>([\s\S]*?)<\/style>/i;

const ALLOWED_CSS_PROPS: Array<{ key: keyof ElementStylePatch; cssProp: string }> = [
  { key: 'color', cssProp: 'color' },
  { key: 'backgroundColor', cssProp: 'background-color' },
  { key: 'fontSize', cssProp: 'font-size' },
  { key: 'fontWeight', cssProp: 'font-weight' },
  { key: 'fontFamily', cssProp: 'font-family' },
  { key: 'lineHeight', cssProp: 'line-height' },
  { key: 'letterSpacing', cssProp: 'letter-spacing' },
  { key: 'textAlign', cssProp: 'text-align' },
  { key: 'padding', cssProp: 'padding' },
  { key: 'margin', cssProp: 'margin' },
  { key: 'borderRadius', cssProp: 'border-radius' },
  { key: 'display', cssProp: 'display' },
  { key: 'flexDirection', cssProp: 'flex-direction' },
  { key: 'justifyContent', cssProp: 'justify-content' },
  { key: 'alignItems', cssProp: 'align-items' },
  { key: 'gap', cssProp: 'gap' },
  { key: 'objectFit', cssProp: 'object-fit' },
];

const CSS_PROP_TO_KEY = new Map<string, keyof ElementStylePatch>(
  ALLOWED_CSS_PROPS.map((item) => [item.cssProp, item.key])
);

export function rgbToHex(input: string | undefined | null): string {
  if (!input) return '#09090b';
  const trimmed = input.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const match = trimmed.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i);
  if (!match) return '#09090b';
  const toHex = (n: string) =>
    Math.max(0, Math.min(255, Number.parseInt(n, 10) || 0))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`;
}

export function isTransparentColor(input: string | undefined | null): boolean {
  if (!input) return true;
  const trimmed = input.trim().toLowerCase();
  if (trimmed === 'transparent') return true;
  const match = trimmed.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)/);
  return Boolean(match && Number.parseFloat(match[1]) === 0);
}

export function parsePxNumber(input: string | undefined | null, fallback = 16): number {
  if (!input) return fallback;
  const match = input.match(/-?[\d.]+/);
  if (!match) return fallback;
  const value = Number.parseFloat(match[0]);
  return Number.isFinite(value) ? value : fallback;
}

export function sanitizeImageUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^(javascript|vbscript|file):/i.test(trimmed)) return null;
  if (/^data:/i.test(trimmed)) {
    if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
      return trimmed.slice(0, 250_000);
    }
    return null;
  }
  if (/^(https?:\/\/|\/|\.\/|\.\.\/)/i.test(trimmed)) {
    return trimmed.replace(/["'<>]/g, '').slice(0, 2000);
  }
  return null;
}

export function sanitizeCssSelector(selector: string): string {
  return selector
    .replace(/[<>{};]/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export function sanitizeCssValue(value: string | undefined | null): string | null {
  if (value == null) return null;
  const cleaned = value
    .replace(/<\/style/gi, '')
    .replace(/[<>{};]/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;
  if (/javascript:|expression\s*\(|url\s*\(/i.test(cleaned)) return null;
  return cleaned.slice(0, 120);
}

export function extractVisualEditRules(html: string): Record<string, ElementStylePatch> {
  const match = html.match(STYLE_BLOCK_RE);
  if (!match) return {};
  const rules: Record<string, ElementStylePatch> = {};
  const body = match[1];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = ruleRe.exec(body)) !== null) {
    const selector = sanitizeCssSelector(m[1]);
    if (!selector) continue;
    const decls: ElementStylePatch = rules[selector] ? { ...rules[selector] } : {};
    for (const part of m[2].split(';')) {
      const colonIdx = part.indexOf(':');
      if (colonIdx === -1) continue;
      const prop = part.slice(0, colonIdx).trim().toLowerCase();
      const key = CSS_PROP_TO_KEY.get(prop);
      if (!key) continue;
      const rawVal = part.slice(colonIdx + 1).replace(/!important/gi, '').trim();
      const safeVal = sanitizeCssValue(rawVal);
      if (safeVal) decls[key] = safeVal;
    }
    if (Object.keys(decls).length > 0) {
      rules[selector] = decls;
    }
  }
  return rules;
}

export function serializeVisualEditRules(rules: Record<string, ElementStylePatch>): string {
  const blocks: string[] = [];
  for (const [rawSelector, styles] of Object.entries(rules)) {
    const selector = sanitizeCssSelector(rawSelector);
    if (!selector) continue;
    const lines: string[] = [];
    for (const { key, cssProp } of ALLOWED_CSS_PROPS) {
      const val = sanitizeCssValue(styles[key]);
      if (val) {
        lines.push(`  ${cssProp}: ${val} !important;`);
      }
    }
    if (lines.length > 0) {
      blocks.push(`${selector} {\n${lines.join('\n')}\n}`);
    }
  }
  return blocks.join('\n\n');
}

function upsertStyleBlock(html: string, cssBody: string): string {
  const trimmed = cssBody.trim();
  if (!trimmed) {
    return html.replace(STYLE_BLOCK_RE, '').replace(/\n{3,}/g, '\n\n');
  }
  const block = `<style ${STYLE_BLOCK_ATTR}>\n${trimmed}\n</style>`;
  if (STYLE_BLOCK_RE.test(html)) {
    return html.replace(STYLE_BLOCK_RE, block);
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${block}\n</head>`);
  }
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (head) => `${head}\n${block}`);
  }
  return `${block}\n${html}`;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttr(text: string): string {
  return escapeHtmlText(text).replace(/"/g, '&quot;');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceLeafTextInHtml(
  html: string,
  tag: string,
  id: string | undefined,
  originalText: string,
  newText: string
): { html: string; updated: boolean } {
  const safeTag = tag.toLowerCase().replace(/[^a-z0-9-]/g, '');
  const escapedNew = escapeHtmlText(newText);
  if (!safeTag) return { html, updated: false };

  if (id) {
    const safeId = escapeRegExp(id.trim());
    const idRe = new RegExp(
      `(<${safeTag}\\b[^>]*\\bid=["']${safeId}["'][^>]*>)([^<]*)(</${safeTag}>)`,
      'i'
    );
    if (idRe.test(html)) {
      return {
        html: html.replace(idRe, `$1${escapedNew}$3`),
        updated: true,
      };
    }
  }

  const cleanOriginal = originalText.trim().replace(/\s+/g, ' ');
  if (!cleanOriginal) return { html, updated: false };

  const flexibleOrig = escapeRegExp(cleanOriginal).replace(/\s+/g, '\\s+');
  const tagTextRe = new RegExp(
    `(<${safeTag}\\b[^>]*>)\\s*(${flexibleOrig})\\s*(</${safeTag}>)`,
    'gi'
  );
  const matches = html.match(tagTextRe);
  if (matches && matches.length === 1) {
    return {
      html: html.replace(tagTextRe, `$1${escapedNew}$3`),
      updated: true,
    };
  }

  return { html, updated: false };
}

function replaceImageAttributesInHtml(
  html: string,
  id: string | undefined,
  originalSrc: string | undefined,
  newSrc: string | null,
  newAlt: string | undefined
): { html: string; updated: boolean } {
  const updateTagAttrs = (tagMarkup: string): string => {
    let next = tagMarkup;
    if (newSrc) {
      if (/\bsrc=["'][^"']*["']/i.test(next)) {
        next = next.replace(/\bsrc=["'][^"']*["']/i, `src="${escapeHtmlAttr(newSrc)}"`);
      } else {
        next = next.replace(/<img\b/i, `<img src="${escapeHtmlAttr(newSrc)}"`);
      }
    }
    if (typeof newAlt === 'string') {
      const safeAlt = escapeHtmlAttr(newAlt.trim());
      if (/\balt=["'][^"']*["']/i.test(next)) {
        next = next.replace(/\balt=["'][^"']*["']/i, `alt="${safeAlt}"`);
      } else {
        next = next.replace(/<img\b/i, `<img alt="${safeAlt}"`);
      }
    }
    return next;
  };

  if (id) {
    const safeId = escapeRegExp(id.trim());
    const idRe = new RegExp(`<img\\b[^>]*\\bid=["']${safeId}["'][^>]*>`, 'i');
    if (idRe.test(html)) {
      return { html: html.replace(idRe, updateTagAttrs), updated: true };
    }
  }

  if (originalSrc) {
    const safeSrc = escapeRegExp(originalSrc.trim());
    const srcRe = new RegExp(`<img\\b[^>]*\\bsrc=["']${safeSrc}["'][^>]*>`, 'gi');
    const matches = html.match(srcRe);
    if (matches && matches.length === 1) {
      return { html: html.replace(srcRe, updateTagAttrs), updated: true };
    }
  }

  return { html, updated: false };
}

export function applyElementEditToFiles(
  files: ProjectFile[],
  entryFile: string,
  edit: VisualElementEdit
): VisualEditApplyResult {
  const cleanEntry = sanitizeFilePath(entryFile) || 'index.html';
  const entryIndex = files.findIndex(
    (f) => sanitizeFilePath(f.path) === cleanEntry || f.path === 'index.html'
  );
  const targetIndex =
    entryIndex !== -1 ? entryIndex : files.findIndex((f) => f.path.toLowerCase().endsWith('.html'));

  if (targetIndex === -1) {
    return {
      files,
      updatedPath: null,
      textUpdated: false,
      imageUpdated: false,
      stylesUpdated: false,
      warning: 'No HTML entry file found to apply visual edits.',
    };
  }

  const targetFile = files[targetIndex];
  let nextHtml = targetFile.content;
  let textUpdated = false;
  let imageUpdated = false;
  let stylesUpdated = false;
  let warning: string | null = null;

  // 1) Image attribute update (for <img> elements)
  if (edit.tag.toLowerCase() === 'img' && (edit.newSrc !== undefined || edit.newAlt !== undefined)) {
    const safeSrc = edit.newSrc ? sanitizeImageUrl(edit.newSrc) : null;
    if (edit.newSrc && !safeSrc) {
      warning = 'Rejected unsafe or unsupported image URL. Use https://, relative paths, or base64 image data.';
    } else {
      const imgRes = replaceImageAttributesInHtml(
        nextHtml,
        edit.id,
        edit.originalSrc,
        safeSrc,
        edit.newAlt
      );
      nextHtml = imgRes.html;
      imageUpdated = imgRes.updated;
      if (!imgRes.updated && (safeSrc || edit.newAlt !== undefined)) {
        warning = 'Could not uniquely match this <img> tag in the HTML source. Use Ask AI for dynamic images.';
      }
    }
  }

  // 2) Direct text edit (only if user modified text and element is a leaf text node)
  const shouldUpdateText =
    edit.tag.toLowerCase() !== 'img' &&
    typeof edit.newText === 'string' &&
    edit.originalText !== undefined &&
    edit.newText.trim() !== edit.originalText.trim();

  if (shouldUpdateText) {
    if (edit.isLeafText === false) {
      warning = 'Skipped direct text replacement because this element contains nested elements.';
    } else {
      const replaced = replaceLeafTextInHtml(
        nextHtml,
        edit.tag,
        edit.id,
        edit.originalText ?? '',
        edit.newText!
      );
      nextHtml = replaced.html;
      textUpdated = replaced.updated;
      if (!replaced.updated) {
        warning =
          'Could not uniquely match this text in the HTML source. Styles were still applied; use Ask AI for dynamic text.';
      }
    }
  }

  // 3) Direct style override merge (idempotent per selector)
  const cleanSelector = sanitizeCssSelector(edit.selector);
  const sanitizedPatch: ElementStylePatch = {};
  for (const { key } of ALLOWED_CSS_PROPS) {
    const val = sanitizeCssValue(edit.styles[key]);
    if (val) sanitizedPatch[key] = val;
  }

  if (cleanSelector && Object.keys(sanitizedPatch).length > 0) {
    const existingRules = extractVisualEditRules(nextHtml);
    existingRules[cleanSelector] = {
      ...(existingRules[cleanSelector] ?? {}),
      ...sanitizedPatch,
    };
    nextHtml = upsertStyleBlock(nextHtml, serializeVisualEditRules(existingRules));
    stylesUpdated = true;
  }

  if (!textUpdated && !imageUpdated && !stylesUpdated) {
    return {
      files,
      updatedPath: null,
      textUpdated: false,
      imageUpdated: false,
      stylesUpdated: false,
      warning: warning ?? 'No changes to apply.',
    };
  }

  const nextFiles = files.map((file, idx) =>
    idx === targetIndex ? { ...file, content: nextHtml, updatedAt: Date.now() } : file
  );

  return {
    files: nextFiles,
    updatedPath: targetFile.path,
    textUpdated,
    imageUpdated,
    stylesUpdated,
    warning,
  };
}

export function resetVisualEditRule(
  files: ProjectFile[],
  entryFile: string,
  selector: string
): ProjectFile[] {
  const cleanEntry = sanitizeFilePath(entryFile) || 'index.html';
  const targetIndex = files.findIndex(
    (f) => sanitizeFilePath(f.path) === cleanEntry || f.path.toLowerCase().endsWith('.html')
  );
  if (targetIndex === -1) return files;

  const targetFile = files[targetIndex];
  const rules = extractVisualEditRules(targetFile.content);
  const cleanSelector = sanitizeCssSelector(selector);
  if (!rules[cleanSelector]) return files;
  delete rules[cleanSelector];
  const nextHtml = upsertStyleBlock(targetFile.content, serializeVisualEditRules(rules));
  return files.map((f, idx) =>
    idx === targetIndex ? { ...f, content: nextHtml, updatedAt: Date.now() } : f
  );
}
