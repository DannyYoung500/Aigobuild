export const HERO_ROTATING_PROMPTS: string[] = [
  'Build a modern SaaS platform with user authentication and subscription management.',
  'Create a stunning website for a premium technology company.',
  'Design a professional analytics dashboard with interactive charts.',
  'Build a complete e-commerce platform with product management and checkout.',
  'Create a modern social networking application.',
  'Develop an AI-powered customer support platform.',
  'Build a project management application for growing teams.',
  'Create a professional financial management dashboard.',
  'Design a real estate marketplace with advanced search.',
  'Build a modern online learning platform.',
  'Create a sophisticated CRM for managing customers and sales.',
  'Develop a booking and appointment management system.',
  'Build a recruitment and job marketplace platform.',
  'Create a responsive portfolio website with elegant animations.',
  'Design a cloud-based business management application.',
  'Build a subscription-based membership platform.',
  'Create an inventory and warehouse management system.',
  'Develop a modern food delivery application.',
  'Build an advanced reporting and business intelligence platform.',
  'Create a complete digital marketplace with vendor accounts.',
  'Build a professional healthcare appointment platform.',
  'Create a modern real estate management dashboard.',
  'Develop a multi-vendor online shopping platform.',
  'Build an AI-powered document management system.',
  'Create a modern education management platform.',
  'Design a professional agency website with a CMS.',
  'Build a complete employee management application.',
  'Create a travel booking and reservation platform.',
  'Develop a modern event management application.',
  'Build a customer feedback and review platform.',
  'Create an advanced sales tracking dashboard.',
  'Design a professional banking-style financial dashboard.',
  'Build a modern fitness and wellness management platform.',
  'Create a collaborative workspace for remote teams.',
  'Develop a digital services marketplace.',
  'Build a modern property rental platform.',
  'Create a professional invoicing and expense management system.',
  'Design an advanced AI-powered productivity application.',
  'Build a complete learning management system with student and instructor accounts.',
  'Create a premium business website with a modern CMS and contact management.',
];

export interface PromptCategorySuggestion {
  label: string;
  prompt: string;
}

export const PROMPT_CATEGORY_SUGGESTIONS: PromptCategorySuggestion[] = [
  {
    label: 'Websites',
    prompt: 'Create a stunning website for a premium technology company with product showcase, case studies, and contact form.',
  },
  {
    label: 'SaaS Applications',
    prompt: 'Build a modern SaaS platform with user authentication, team workspaces, and subscription management.',
  },
  {
    label: 'Dashboards',
    prompt: 'Design a professional analytics dashboard with interactive charts, KPI summaries, and date range filtering.',
  },
  {
    label: 'E-commerce',
    prompt: 'Build a complete e-commerce platform with product catalog, variant selection, shopping bag, and checkout flow.',
  },
  {
    label: 'Social Platforms',
    prompt: 'Create a modern social networking application with user profiles, interactive feed, likes, and comments.',
  },
  {
    label: 'Business Tools',
    prompt: 'Create a professional invoicing and expense management system with client records, status filters, and totals.',
  },
  {
    label: 'AI Applications',
    prompt: 'Develop an AI-powered document management system with smart search, summaries, and categorized folders.',
  },
  {
    label: 'Marketplaces',
    prompt: 'Create a complete digital marketplace with vendor accounts, searchable listings, filters, and order tracking.',
  },
];

const DASHBOARD_PRIMARY_PROMPTS: string[] = [
  'Build a complete SaaS application with authentication and billing.',
  'Create a professional business website with multiple pages.',
  'Design an advanced analytics dashboard with interactive charts.',
  'Build a modern e-commerce platform with shopping cart and checkout.',
  'Create a social networking application with user profiles and messaging.',
  'Develop a CRM with customer management and sales tracking.',
  'Build a project management application with team collaboration.',
  'Create a modern AI-powered productivity platform.',
  'Design a professional marketplace with vendor accounts.',
  'Build a financial management application with reports.',
  'Create a modern booking and appointment system.',
  'Develop a complete online learning platform.',
  'Build an inventory management application.',
  'Create a recruitment and job listing platform.',
  'Design a premium portfolio website.',
  'Build an employee management system.',
  'Create a property management platform.',
  'Develop a customer support application.',
  'Build a subscription management dashboard.',
  'Create a modern business intelligence platform.',
];

// Combine the 20 dashboard-specific prompts with remaining unique examples from the landing prompt library
export const DASHBOARD_ROTATING_PROMPTS: string[] = (() => {
  const seen = new Set(DASHBOARD_PRIMARY_PROMPTS.map((p) => p.trim().toLowerCase()));
  const extra = HERO_ROTATING_PROMPTS.filter((p) => {
    const key = p.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return [...DASHBOARD_PRIMARY_PROMPTS, ...extra];
})();

export const DASHBOARD_QUICK_SUGGESTIONS: PromptCategorySuggestion[] = [
  {
    label: 'Website',
    prompt: 'Create a professional multi-page business website with hero section, services, case studies, about page, and contact form.',
  },
  {
    label: 'SaaS Application',
    prompt: 'Build a complete SaaS application with user authentication, team workspaces, role permissions, and subscription billing.',
  },
  {
    label: 'Dashboard',
    prompt: 'Design an advanced analytics dashboard with interactive charts, KPI summary cards, date range filters, and exportable tables.',
  },
  {
    label: 'E-commerce',
    prompt: 'Build a modern e-commerce platform with product catalog, variant selection, shopping cart drawer, and checkout flow.',
  },
  {
    label: 'AI Application',
    prompt: 'Create a modern AI-powered productivity platform with smart document workspace, structured notes, search, and workflow actions.',
  },
  {
    label: 'Social Platform',
    prompt: 'Create a social networking application with user profiles, interactive activity feed, comments, notifications, and messaging.',
  },
  {
    label: 'Business Software',
    prompt: 'Develop a CRM and operations workspace with customer directory, pipeline tracking, invoicing records, and status filters.',
  },
  {
    label: 'Marketplace',
    prompt: 'Design a professional multi-vendor marketplace with vendor accounts, searchable listings, category filters, and order tracking.',
  },
];

export function deriveProjectName(prompt: string): string {
  const cleaned = prompt
    .replace(/^(build|create|design|make|develop|launch|plan)\s+(a|an|the)\s+/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return 'Untitled Project';
  const raw = words.join(' ').replace(/[.,;:!?]+$/, '');
  return raw.charAt(0).toUpperCase() + raw.slice(1).slice(0, 48);
}

export type TypewriterPhase = 'typing' | 'pausing' | 'deleting';

export interface TypewriterState {
  promptIndex: number;
  charIndex: number;
  phase: TypewriterPhase;
}

export interface TypewriterStepResult {
  next: TypewriterState;
  delayMs: number;
  text: string;
}

export function stepTypewriter(
  state: TypewriterState,
  prompts: string[] = HERO_ROTATING_PROMPTS
): TypewriterStepResult {
  if (prompts.length === 0) {
    return { next: state, delayMs: 1000, text: '' };
  }
  const safeIndex = ((state.promptIndex % prompts.length) + prompts.length) % prompts.length;
  const full = prompts[safeIndex];

  if (state.phase === 'typing') {
    if (state.charIndex < full.length) {
      const nextChar = state.charIndex + 1;
      return {
        next: { promptIndex: safeIndex, charIndex: nextChar, phase: nextChar === full.length ? 'pausing' : 'typing' },
        delayMs: nextChar === full.length ? 1900 : 32,
        text: full.slice(0, nextChar),
      };
    }
    return {
      next: { promptIndex: safeIndex, charIndex: full.length, phase: 'pausing' },
      delayMs: 1900,
      text: full,
    };
  }

  if (state.phase === 'pausing') {
    return {
      next: { promptIndex: safeIndex, charIndex: full.length, phase: 'deleting' },
      delayMs: 18,
      text: full,
    };
  }

  // deleting
  if (state.charIndex > 0) {
    const nextChar = state.charIndex - 1;
    return {
      next: { promptIndex: safeIndex, charIndex: nextChar, phase: 'deleting' },
      delayMs: 16,
      text: full.slice(0, nextChar),
    };
  }

  const nextPrompt = (safeIndex + 1) % prompts.length;
  return {
    next: { promptIndex: nextPrompt, charIndex: 0, phase: 'typing' },
    delayMs: 360,
    text: '',
  };
}

export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_DOC_EXTENSIONS = new Set([
  'txt',
  'md',
  'json',
  'csv',
  'html',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'pdf',
  'xml',
]);

export function validateAttachmentFile(
  file: { name: string; type: string; size: number },
  existingCount: number
): string | null {
  if (existingCount >= MAX_ATTACHMENTS) {
    return `You can attach up to ${MAX_ATTACHMENTS} files per prompt.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return `"${file.name}" exceeds the 4 MB limit.`;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const isImage = ALLOWED_IMAGE_TYPES.has(file.type) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
  const isDoc =
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    file.type === 'application/pdf' ||
    ALLOWED_DOC_EXTENSIONS.has(ext);

  if (!isImage && !isDoc) {
    return `"${file.name}" is not a supported image or document type.`;
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
