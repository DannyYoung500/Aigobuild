import aiRouterImg from '../assets/images/ai_router_monolith_1798626020667.jpg';
import analyticsImg from '../assets/images/template_analytics_mono_1798229342857.jpg';
import codeStudioImg from '../assets/images/code_studio_monolith_1798626022677.jpg';
import commerceImg from '../assets/images/template_commerce_mono_1798229343221.jpg';
import importBridgeImg from '../assets/images/import_bridge_monolith_1798626021525.jpg';
import mobileFrameImg from '../assets/images/mobile_frame_monolith_1798626021493.jpg';
import portalsImg from '../assets/images/build_portals_mono_1798392392623.jpg';
import saasImg from '../assets/images/template_saas_mono_1798229344716.jpg';
import websitesImg from '../assets/images/build_websites_mono_1798392391236.jpg';

export type BlueprintCategory =
  | 'All'
  | 'Websites'
  | 'SaaS'
  | 'Dashboards'
  | 'E-commerce'
  | 'Mobile'
  | 'Internal Tools';

export const BLUEPRINT_CATEGORIES: readonly BlueprintCategory[] = [
  'All',
  'Websites',
  'SaaS',
  'Dashboards',
  'E-commerce',
  'Mobile',
  'Internal Tools',
];

export interface AppBlueprint {
  id: string;
  category: Exclude<BlueprintCategory, 'All'>;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
  logos: readonly string[];
  stackLabel: string;
  prompt: string;
}

/**
 * Real starter prompt blueprints that open directly inside AI Workspace.
 * These are prompt launchpads — never presented as fabricated customer apps or published templates.
 */
export const APP_BLUEPRINTS: readonly AppBlueprint[] = [
  {
    id: 'marketing-site',
    category: 'Websites',
    title: 'Company Website',
    description: 'Responsive landing page with editorial sections, pricing comparison, FAQ accordion, and validated contact form.',
    imageSrc: websitesImg,
    imageAlt: 'Layered monochrome architectural plates representing a company website layout',
    logos: ['react', 'tailwind', 'vercel'],
    stackLabel: 'React · Tailwind · Vercel',
    prompt:
      'Build a responsive company website with a sticky header, focused hero section, feature grid, pricing comparison, FAQ accordion, validated contact form, and clean footer.',
  },
  {
    id: 'saas-workspace',
    category: 'SaaS',
    title: 'SaaS Application',
    description: 'Multi-page workspace with sidebar navigation, account settings, team roles, and subscription tier views.',
    imageSrc: saasImg,
    imageAlt: 'Minimalist monochrome software architecture representing a SaaS workspace',
    logos: ['supabase', 'stripe', 'nextjs'],
    stackLabel: 'Next.js · Supabase · Stripe',
    prompt:
      'Build a SaaS application with collapsible sidebar navigation, overview metrics, team member management, account settings, and subscription billing views.',
  },
  {
    id: 'analytics-dashboard',
    category: 'Dashboards',
    title: 'Analytics Dashboard',
    description: 'KPI reporting interface with interactive charts, date-range filters, sortable data tables, and CSV export.',
    imageSrc: analyticsImg,
    imageAlt: 'Brushed monochrome architectural fins representing an analytics dashboard',
    logos: ['typescript', 'react', 'postgresql'],
    stackLabel: 'React · TypeScript · PostgreSQL',
    prompt:
      'Design an analytics dashboard with tabular KPI summary cards, interactive time-series charts, search and filter controls, a sortable data table, and CSV export.',
  },
  {
    id: 'commerce-store',
    category: 'E-commerce',
    title: 'Online Storefront',
    description: 'Filterable product catalog, detail modal with variant selection, slide-over shopping bag, and checkout flow.',
    imageSrc: commerceImg,
    imageAlt: 'Refined monochrome retail visual representing an online storefront',
    logos: ['stripe', 'paystack', 'react'],
    stackLabel: 'React · Stripe · Paystack',
    prompt:
      'Build a responsive e-commerce storefront with category filtering, search, product variant selector, slide-over cart drawer with live totals, and checkout summary.',
  },
  {
    id: 'mobile-pwa',
    category: 'Mobile',
    title: 'Mobile-First PWA',
    description: 'Touch-friendly Android and iOS app layout with bottom navigation, offline-ready manifest, and clean cards.',
    imageSrc: mobileFrameImg,
    imageAlt: 'Two matte titanium mobile frames standing on dark basalt stone',
    logos: ['react', 'tailwind', 'vite'],
    stackLabel: 'PWA · React · Vite',
    prompt:
      'Create a mobile-first progressive web app with bottom tab navigation, swipe-friendly cards, fast search, settings drawer, and clean dark and light themes.',
  },
  {
    id: 'ai-tool',
    category: 'Internal Tools',
    title: 'AI Workflow Tool',
    description: 'Prompt studio with streaming output panel, model selection, saved history list, and structured export.',
    imageSrc: aiRouterImg,
    imageAlt: 'Anodized black aluminum routing prism representing an AI workflow application',
    logos: ['groq', 'gemini', 'openai'],
    stackLabel: 'Groq · Gemini · OpenAI',
    prompt:
      'Build an AI workflow studio interface with a prompt composer, history sidebar, model selector, structured output cards, copy/export controls, and clear error states.',
  },
  {
    id: 'client-portal',
    category: 'SaaS',
    title: 'Client Portal',
    description: 'Authenticated portal for deliverables, milestone status, shared documents, and project communication.',
    imageSrc: portalsImg,
    imageAlt: 'Concentric brushed silver and smoked glass arches representing a client portal',
    logos: ['supabase', 'github', 'vercel'],
    stackLabel: 'Supabase · GitHub · Vercel',
    prompt:
      'Build a client portal with project milestones, shared document list, activity feed, review feedback threads, and responsive desktop and mobile navigation.',
  },
  {
    id: 'internal-ops',
    category: 'Internal Tools',
    title: 'Operations Console',
    description: 'Record management console with batch filters, inline editing, role checks, and audit log history.',
    imageSrc: codeStudioImg,
    imageAlt: 'Modular dark graphite and glass grid representing an operations console',
    logos: ['postgresql', 'typescript', 'nodejs'],
    stackLabel: 'Node.js · TypeScript · PostgreSQL',
    prompt:
      'Build an internal operations console with structured record tables, status filters, detail slide-over drawer, create/edit modal with validation, and audit history.',
  },
  {
    id: 'migration-hub',
    category: 'Internal Tools',
    title: 'Data & Import Hub',
    description: 'Upload CSV or JSON datasets, preview parsed rows, validate column mappings, and export clean results.',
    imageSrc: importBridgeImg,
    imageAlt: 'Precision brushed aluminum bridge planes representing data import and sync workflows',
    logos: ['typescript', 'supabase', 'github'],
    stackLabel: 'TypeScript · Supabase · GitHub',
    prompt:
      'Build a data import hub where users can upload CSV or JSON files, preview rows, flag validation issues, filter records, and export normalized results.',
  },
];

export const PLATFORM_BRAND_ECOSYSTEM = [
  { id: 'groq', label: 'Groq' },
  { id: 'llama', label: 'Llama' },
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Claude' },
  { id: 'react', label: 'React' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'tailwind', label: 'Tailwind' },
  { id: 'supabase', label: 'Supabase' },
  { id: 'github', label: 'GitHub' },
  { id: 'vercel', label: 'Vercel' },
  { id: 'stripe', label: 'Stripe' },
  { id: 'paystack', label: 'Paystack' },
  { id: 'openapi', label: 'OpenAPI 3.1' },
  { id: 'owasp', label: 'OWASP' },
  { id: 'playwright', label: 'Playwright' },
] as const;
