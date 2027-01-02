const PROVIDER_ALIASES: Array<{ id: string; names: string[] }> = [
  { id: 'github', names: ['github'] },
  { id: 'vercel', names: ['vercel'] },
  { id: 'gitlab', names: ['gitlab'] },
  { id: 'supabase', names: ['supabase'] },
  { id: 'firebase', names: ['firebase'] },
  { id: 'storage', names: ['cloud storage', 'storage provider'] },
  { id: 'gmail', names: ['gmail'] },
  { id: 'gdrive', names: ['google drive'] },
  { id: 'gdocs', names: ['google docs', 'google document'] },
  { id: 'gsheets', names: ['google sheets', 'spreadsheet'] },
  { id: 'gcalendar', names: ['google calendar'] },
  { id: 'slack', names: ['slack'] },
  { id: 'discord', names: ['discord'] },
  { id: 'notion', names: ['notion'] },
  { id: 'linear', names: ['linear'] },
  { id: 'trello', names: ['trello'] },
  { id: 'groq', names: ['groq'] },
  { id: 'openai', names: ['openai'] },
  { id: 'gemini', names: ['gemini'] },
  { id: 'anthropic', names: ['anthropic', 'claude'] },
  { id: 'stripe', names: ['stripe'] },
  { id: 'paypal', names: ['paypal'] },
  { id: 'figma', names: ['figma'] },
  { id: 'analytics', names: ['analytics'] },
  { id: 'automation', names: ['automation'] },
];

const CONNECT_ACTION = /^(?:please\s+)?(?:(?:i\s+(?:want|need)\s+to|can\s+you|could\s+you|would\s+you)\s+)?(?:connect|link|set\s+up|setup|open|show|bring\s+out|add)\s+(?:the\s+)?/i;

/**
 * Detect a clear request to open a provider's connection screen.
 * Returns a catalogue provider ID only when the user explicitly asks to connect,
 * link, set up, open, show, or add that named connector.
 */
export function getConnectorConnectionIntent(message: string): string | null {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 180) return null;
  const actionMatch = text.match(CONNECT_ACTION);
  if (!actionMatch) return null;
  const target = text.slice(actionMatch[0].length).toLowerCase().replace(/^(?:(?:my|our|your|the)\s+)?/, '');
  for (const provider of PROVIDER_ALIASES) {
    if (provider.names.some((name) =>
      target === name ||
      target.startsWith(name + ' ') ||
      target.startsWith(name + '.') ||
      target.startsWith(name + ',')
    )) {
      return provider.id;
    }
  }
  return null;
}
