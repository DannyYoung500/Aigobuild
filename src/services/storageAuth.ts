/** Require a verified Supabase user before private project data can be written. */
export function requireUserId(uid: string | null): string {
  if (!uid) throw new Error('Sign in to AigoBuild before saving or accessing private project data.');
  return uid;
}
