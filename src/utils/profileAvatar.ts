type AvatarIdentity = {
  identity_data?: Record<string, unknown> | null;
};

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || !url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Resolve the user's saved AigoBuild avatar first, then OAuth provider metadata.
 * Only HTTPS image URLs are accepted; unsafe schemes and relative paths are ignored.
 */
export function getProfileAvatarUrl(
  savedAvatarUrl: unknown,
  userMetadata: Record<string, unknown> = {},
  identities: readonly AvatarIdentity[] = []
): string | null {
  const identityPhotos = identities.flatMap((identity) => {
    const data = identity.identity_data ?? {};
    return [data.avatar_url, data.picture, data.photo_url, data.photoURL];
  });

  const candidates = [
    savedAvatarUrl,
    userMetadata.avatar_url,
    userMetadata.picture,
    userMetadata.photo_url,
    userMetadata.photoURL,
    ...identityPhotos,
  ];

  for (const candidate of candidates) {
    const resolved = safeHttpsUrl(candidate);
    if (resolved) return resolved;
  }

  return null;
}
