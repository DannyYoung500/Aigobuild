export function isConversationalTurn(message: string): boolean {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text) return false;
  // Capability questions about browsing are conversation, not a command to search yet.
  // Keep this before isResearchRequest so "Can you search online?" is not misrouted as research.
  if (/^(can|could|would|do) you (search|browse|look) (?:online|the web|the internet)[?.! ]*$/i.test(text)) return true;
  if (isResearchRequest(text)) return false;
  // Short topical follow-ups are ordinary conversation; the server can promote them to web research using chat history.
  if (/^(?:and )?(?:what about|what of|how about|how of)\b/i.test(text) || /^and\s+.{1,80}[?.!]?$/i.test(text)) return true;
  const implementationRequest = /\b(build|create|make|develop|implement|design|add|change|update|fix|debug|edit|modify|improve|generate|write|integrate|connect|deploy|refactor|upgrade|architect|plan)\b/i.test(text);
  if (implementationRequest) return false;
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|howdy|yo|thanks|thank you|thx|ok|okay|alright|got it|nice|great|cool|bye|goodbye)( there| again)?[!.?, ]*$/i.test(text)) return true;
  if (/^(how are you|how's it going|what's up|whats up)[!.?, ]*$/i.test(text)) return true;
  return text.length <= 140 && /\?$/.test(text) && /^(what|who|when|where|why|how|is|are|was|were|do|does|did|can|could|would|should|will|has|have|may|might)\b/i.test(text);
}

/** True when the user is asking for external research rather than project implementation. */
export function isResearchRequest(message: string): boolean {
  const text = message.trim();
  if (!text) return false;
  return /^(?:please )?(?:search|find|research|look for)\b/i.test(text) ||
    /\b(search (?:the )?web|search online|look (?:it|this|that) up|find (?:the )?latest|latest (?:news|updates|version|price)|current (?:price|news|status|version|rate)|as of (?:today|now)|today's|right now|this week|recent (?:news|updates|changes)|compare (?:the )?latest)\b/i.test(text);
}


/** Detect a short follow-up that continues an explicit web-research thread. */
export function isResearchFollowUp(messages: Array<{ role: 'user' | 'assistant'; content: string }>): boolean {
  if (messages.length < 2) return false;
  const latestUserIndex = messages.map((message) => message.role).lastIndexOf('user');
  if (latestUserIndex < 1) return false;
  const latest = messages[latestUserIndex].content.trim();
  if (latest.length > 100 || !(/^(?:and\s+)?(?:what about|what of|how about|how of)\b/i.test(latest) || /^and\s+.{1,80}[?.!]?$/i.test(latest))) return false;
  return messages.slice(0, latestUserIndex).some((message) =>
    message.role === 'user' && isResearchRequest(message.content)
  );
}
