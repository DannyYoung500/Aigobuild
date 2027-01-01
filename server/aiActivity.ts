export interface AiActivityItem {
  category: 'thinking' | 'tool';
  message: string;
}

const TOOL_ACTIVITY: Record<string, string> = {
  google_search_call: 'AI is searching the web.',
  code_execution_call: 'AI is running code.',
  url_context_call: 'AI is reading the supplied web page.',
  mcp_server_tool_call: 'AI is using an authorised connected tool.',
};

export function getGeminiStepActivity(stepType: string | undefined): AiActivityItem | null {
  if (!stepType) return null;
  if (stepType === 'thought') {
    return { category: 'thinking', message: 'AI is analysing the request.' };
  }
  if (stepType === 'model_output') {
    return { category: 'thinking', message: 'AI is preparing its response.' };
  }
  const toolMessage = TOOL_ACTIVITY[stepType];
  return toolMessage ? { category: 'tool', message: toolMessage } : null;
}

/** Keep provider summaries useful while preventing credentials from entering activity logs. */
export function sanitizeAiActivitySummary(value: string): string {
  return value
    .replace(/\b(gsk_[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{8,}|AIza[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9_-]{8,})\b/g, '[redacted]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);
}
