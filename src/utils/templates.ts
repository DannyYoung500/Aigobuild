import type { TemplateCategory, TemplateItem } from '../types';

export const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  'All',
  'Business Websites',
  'SaaS',
  'Dashboards',
  'Commerce',
  'Marketing',
  'Blogs',
  'Admin Panels',
  'Telegram Mini Apps',
  'Social Platforms',
  'Developer Tools',
  'Portfolios',
];

export const TEMPLATE_SCHEMATICS: Array<{
  id: TemplateItem['schematic'];
  label: string;
}> = [
  { id: 'grid', label: 'Card Grid' },
  { id: 'split', label: 'Split App' },
  { id: 'columns', label: 'Dashboard' },
  { id: 'editorial', label: 'Editorial' },
  { id: 'console', label: 'Console' },
  { id: 'catalog', label: 'Storefront' },
];

/**
 * Intentionally empty. AigoBuild Gallery displays ONLY templates created and
 * published by the platform owner via Supabase / the Owner Template Manager.
 */
export const TEMPLATES: TemplateItem[] = [];

export function filterTemplates(
  templates: TemplateItem[],
  query: string,
  category: TemplateCategory
): TemplateItem[] {
  const q = query.trim().toLowerCase();
  return templates.filter((t) => {
    const matchesCat = category === 'All' || t.category === category;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.stack.toLowerCase().includes(q)
    );
  });
}
