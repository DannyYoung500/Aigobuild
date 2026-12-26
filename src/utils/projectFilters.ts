import type { Project, ProjectType } from '../types';
import { inferProjectType, PROJECT_TYPE_LABELS } from './projectIdentity';

export type ProjectStatusFilter = 'all' | 'pinned' | 'ready' | 'draft' | 'error' | 'archived';

export function filterAndSortProjects(
  projects: Project[],
  opts: {
    query: string;
    typeFilter: 'all' | ProjectType;
    statusFilter: ProjectStatusFilter;
    sortBy: 'updated' | 'name';
  }
): Project[] {
  const q = opts.query.trim().toLowerCase();

  return projects
    .filter((p) => {
      const isArchived = Boolean(p.archived);
      if (opts.statusFilter === 'archived') {
        if (!isArchived) return false;
      } else {
        // Hide archived projects from normal views unless explicitly filtering Archived
        if (isArchived) return false;
        if (opts.statusFilter === 'pinned' && !p.pinned) return false;
        if (
          (opts.statusFilter === 'ready' || opts.statusFilter === 'draft' || opts.statusFilter === 'error') &&
          p.status !== opts.statusFilter
        ) {
          return false;
        }
      }

      if (opts.typeFilter !== 'all' && inferProjectType(p) !== opts.typeFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        PROJECT_TYPE_LABELS[inferProjectType(p)].toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      // Pinned projects always float to the top inside non-archived views
      if (opts.statusFilter !== 'archived') {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
      }
      return opts.sortBy === 'name'
        ? a.name.localeCompare(b.name)
        : b.updatedAt - a.updatedAt;
    });
}
