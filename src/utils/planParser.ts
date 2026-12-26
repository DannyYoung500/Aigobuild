export interface PlanStep {
  id: string;
  title: string;
  checked: boolean;
}

/**
 * Extracts crisp, actionable build checklist steps from Plan mode markdown.
 * Prefers explicit markdown checkboxes, then numbered items, then bullet items
 * (excluding clarifying questions).
 */
export function extractPlanSteps(markdownText: string): PlanStep[] {
  const lines = markdownText.replace(/\r\n/g, '\n').split('\n');
  const checkboxItems: PlanStep[] = [];
  const numberedItems: PlanStep[] = [];
  const bulletItems: PlanStep[] = [];

  let inCodeFence = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (raw.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence || !raw) continue;

    // 1. Markdown checkboxes: - [ ] Step or * [x] Step
    const cbMatch = raw.match(/^[-*]\s+\[([ xX])\]\s+(.+)$/);
    if (cbMatch) {
      const title = cleanStepTitle(cbMatch[2]);
      if (isValidStep(title)) {
        checkboxItems.push({
          id: `step_cb_${checkboxItems.length}`,
          title,
          checked: cbMatch[1].toLowerCase() === 'x',
        });
      }
      continue;
    }

    // 2. Numbered list items: 1. Build layout
    const numMatch = raw.match(/^\d+[.)]\s+(.+)$/);
    if (numMatch) {
      const title = cleanStepTitle(numMatch[1]);
      if (isValidStep(title)) {
        numberedItems.push({
          id: `step_n_${numberedItems.length}`,
          title,
          checked: false,
        });
      }
      continue;
    }

    // 3. Top-level bullets: - Implement filter state
    const bulMatch = raw.match(/^[-*]\s+(.+)$/);
    if (bulMatch) {
      const title = cleanStepTitle(bulMatch[1]);
      if (isValidStep(title)) {
        bulletItems.push({
          id: `step_b_${bulletItems.length}`,
          title,
          checked: false,
        });
      }
    }
  }

  const chosen =
    checkboxItems.length >= 2
      ? checkboxItems
      : numberedItems.length >= 2
      ? numberedItems
      : bulletItems.length >= 3
      ? bulletItems
      : [];

  // Deduplicate by lowercase title
  const seen = new Set<string>();
  const unique: PlanStep[] = [];
  for (const item of chosen) {
    const key = item.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
    if (unique.length >= 12) break;
  }
  return unique;
}

function cleanStepTitle(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidStep(title: string): boolean {
  if (title.length < 6 || title.length > 180) return false;
  if (title.endsWith('?')) return false;
  return true;
}

export function buildStepPrompt(step: PlanStep, completedSteps: PlanStep[], totalCount: number): string {
  const doneNote =
    completedSteps.length > 0
      ? `Completed steps so far: ${completedSteps.map((s) => s.title).join('; ')}.`
      : 'This is the first step of the approved plan.';
  return [
    `Implement this step from the approved plan (progress ${completedSteps.length + 1}/${totalCount}):`,
    `Step: ${step.title}`,
    doneNote,
    'Update only the files needed for this step and return complete working file blocks.',
  ].join('\n\n');
}
