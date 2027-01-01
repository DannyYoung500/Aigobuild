export function isConversationalTurn(message: string): boolean {
  const text = message.trim().replace(/\s+/g, ' ');
  if (!text) return false;
  // Capability questions about browsing are conversation, not a command to invent a search project.
  if (/^(can|could|would|do) you (search|browse|look) (?:online|the web|the internet)[?.! ]*$/i.test(text)) return true;
  const implementationRequest = /\b(build|create|make|develop|implement|design|add|change|update|fix|debug|edit|modify|improve|generate|code|write|integrate|connect|deploy|refactor|upgrade|architect|plan)\b/i.test(text);
  if (implementationRequest) return false;
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|howdy|yo|thanks|thank you|thx|ok|okay|alright|got it|nice|great|cool|bye|goodbye)( there| again)?[!.?, ]*$/i.test(text)) return true;
  if (/^(how are you|how's it going|what's up|whats up)[!.?, ]*$/i.test(text)) return true;
  return text.length <= 140 && /\?$/.test(text) && /^(what|who|when|where|why|how|is|are|was|were|do|does|did|can|could|would|should|will|has|have|may|might)\b/i.test(text);
}
