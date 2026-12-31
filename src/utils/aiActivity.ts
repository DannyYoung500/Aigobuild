export type AiActivityStatus = 'running' | 'done' | 'error';

export interface AiActivityItem {
  id: string;
  title: string;
  detail?: string;
  status: AiActivityStatus;
  at: number;
}

export function upsertAiActivity(
  current: AiActivityItem[],
  next: AiActivityItem
): AiActivityItem[] {
  const index = current.findIndex((item) => item.id === next.id);
  if (index < 0) return [...current, next];
  return current.map((item, itemIndex) => itemIndex === index ? next : item);
}

export function formatAiElapsed(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}
