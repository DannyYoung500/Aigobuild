export interface WorkspaceStatusInput {
  isGenerating: boolean;
  isLoading: boolean;
  issueCount: number;
  fileCount: number;
}

export interface WorkspaceStatus {
  label: string;
  detail: string;
  tone: 'busy' | 'muted' | 'warning' | 'success';
}

export function getWorkspaceStatus(input: WorkspaceStatusInput): WorkspaceStatus {
  if (input.isGenerating) {
    return { label: 'Building', detail: 'AI is updating your project', tone: 'busy' };
  }

  if (input.isLoading) {
    return { label: 'Loading', detail: 'Getting your project ready', tone: 'muted' };
  }

  if (input.issueCount > 0) {
    return {
      label: 'Needs attention',
      detail: `${input.issueCount} checks to review`,
      tone: 'warning',
    };
  }

  if (input.fileCount === 0) {
    return { label: 'Ready to start', detail: 'Your first build starts here', tone: 'muted' };
  }

  return {
    label: 'Workspace ready',
    detail: `${input.fileCount} project files`,
    tone: 'success',
  };
}
