const PROVIDER_ALIASES: Array<{ id: string; names: string[] }> = [
  { id: 'github', names: ['github'] },
  { id: 'vercel', names: ['vercel'] },
  { id: 'gitlab', names: ['gitlab'] },
  { id: 'auth', names: ['clerk auth', 'clerk'] },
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
  { id: 'email', names: ['resend email', 'resend'] },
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

const CONNECT_ACTION = /^(?:please\s+)?(?:(?:i\s+(?:want|need)\s+to|can\s+you|could\s+you|would\s+you)\s+)?(?:connect|link|set\s+up|setup|open|show(?:\s+me)?|bring\s+out|add)\s+(?:to\s+)?(?:the\s+)?/i;

export function getConnectorConnectionIntent(message: string): string | null {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 180) return null;
  const actionMatch = text.match(CONNECT_ACTION);
  if (!actionMatch) return null;
  const target = text.slice(actionMatch[0].length).toLowerCase().replace(/^(?:(?:my|our|your|the)\s+)?/, '');
  for (const provider of PROVIDER_ALIASES) {
    if (provider.names.some((name) => {
      if (!target.startsWith(name)) return false;
      const next = target[name.length];
      return next === undefined || /[\s.,!?]/.test(next);
    })) {
      return provider.id;
    }
  }
  return null;
}


/** True when the user wants to browse the connector catalogue without naming a provider. */
export function isConnectorCatalogRequest(message: string): boolean {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 140) return false;
  return /^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:show(?:\s+me)?|open|bring\s+out|list|choose|connect)\s+(?:(?:one\s+of(?:\s+(?:the|your|my|available))?|the|my|your|available)\s+)*(?:connectors?|integrations?|tools)(?:\s+(?:catalog|catalogue|list))?[?.!]*$/i.test(text);
}
