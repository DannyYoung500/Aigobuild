import type { Project, ProjectType } from '../types';

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  web: 'Website',
  saas: 'SaaS App',
  dashboard: 'Dashboard',
  commerce: 'E-commerce',
  marketplace: 'Marketplace',
  ai: 'AI Application',
  tool: 'Developer Tool',
  portfolio: 'Portfolio',
};

export function inferProjectType(project: Pick<Project, 'name' | 'description' | 'templateId' | 'projectType'>): ProjectType {
  if (project.projectType) return project.projectType;
  const hay = `${project.templateId ?? ''} ${project.name} ${project.description}`.toLowerCase();
  if (/\b(shop|store|commerce|checkout|cart|kanso)\b/.test(hay)) return 'commerce';
  if (/\b(marketplace|vendor|listing|rental)\b/.test(hay)) return 'marketplace';
  if (/\b(analytics|dashboard|ledger|kpi|report|bi)\b/.test(hay)) return 'dashboard';
  if (/\b(portfolio|editorial|studio|agency|showcase)\b/.test(hay)) return 'portfolio';
  if (/\b(saas|subscription|billing|crm|monolith|workspace|team)\b/.test(hay)) return 'saas';
  if (/\b(ai|assistant|prompt|agent|document)\b/.test(hay)) return 'ai';
  if (/\b(api|cli|console|editor|dev|tool|sdk|webhook)\b/.test(hay)) return 'tool';
  return 'web';
}

export function formatRelativeDate(timestampMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestampMs).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(timestampMs).getFullYear() !== new Date(nowMs).getFullYear() ? 'numeric' : undefined,
  });
}

export function isValidProjectIconUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('data:image/')) {
    // Allow standard safe image data URIs up to ~200 KB (base64 PNG/JPEG/WebP/SVG)
    return /^data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);base64,/i.test(trimmed) && trimmed.length <= 280000;
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'P';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
