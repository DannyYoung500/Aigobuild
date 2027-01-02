import type { AiStreamActivity } from '../services/aiClient';

export function appendAiActivity(
  current: AiStreamActivity[],
  next: AiStreamActivity,
  limit = 24
): AiStreamActivity[] {
  const message = next.message.replace(/\s+/g, ' ').trim().slice(0, 420);
  if (!message) return current;
  if (current[current.length - 1]?.category === next.category && current[current.length - 1]?.message === message) {
    return current;
  }
  return [...current, { category: next.category, message }].slice(-Math.max(1, limit));
}
