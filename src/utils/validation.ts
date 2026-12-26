export const LIMITS = {
  displayNameMin: 1,
  displayNameMax: 80,
  emailMax: 160,
  projectNameMin: 1,
  projectNameMax: 100,
  projectDescMax: 400,
  filePathMax: 200,
  fileContentMax: 200000,
  promptMax: 20000,
} as const;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (trimmed.length > LIMITS.emailMax) return 'Email address is too long.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Password is required.';
  if (password.length < 6) return 'Password must be at least 6 characters.';
  if (password.length > 128) return 'Password is too long.';
  return null;
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < LIMITS.displayNameMin) return 'Display name is required.';
  if (trimmed.length > LIMITS.displayNameMax) return `Display name must be under ${LIMITS.displayNameMax} characters.`;
  return null;
}

export function validateProjectName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < LIMITS.projectNameMin) return 'Project name is required.';
  if (trimmed.length > LIMITS.projectNameMax) return `Project name must be under ${LIMITS.projectNameMax} characters.`;
  return null;
}

export function validatePrompt(prompt: string): string | null {
  const trimmed = prompt.trim();
  if (!trimmed) return 'Describe what you want to build first.';
  if (trimmed.length > LIMITS.promptMax) return 'Prompt exceeds maximum allowed length.';
  return null;
}

export function validateSignUpForm(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const nameErr = validateDisplayName(input.displayName);
  if (nameErr) errors.displayName = nameErr;
  const emailErr = validateEmail(input.email);
  if (emailErr) errors.email = emailErr;
  const passErr = validatePassword(input.password);
  if (passErr) errors.password = passErr;
  if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}

export function validateLoginForm(input: { email: string; password: string }): Record<string, string> {
  const errors: Record<string, string> = {};
  const emailErr = validateEmail(input.email);
  if (emailErr) errors.email = emailErr;
  const passErr = validatePassword(input.password);
  if (passErr) errors.password = passErr;
  return errors;
}

export function mapAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'That email address is not formatted correctly.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email.';
    case 'auth/weak-password':
      return 'Choose a stronger password (at least 6 characters).';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion.';
    case 'invalid_credentials':
      return 'Incorrect email or password.';
    case 'user_already_exists':
      return 'An account already exists with this email.';
    case 'weak_password':
      return 'Choose a stronger password.';
    case 'email_not_confirmed':
      return 'Please confirm your email address before signing in.';
    case 'provider_disabled':
    case 'email_provider_disabled':
      return 'Email/password sign-in is disabled in Supabase Auth. Enable the Email provider in Supabase Authentication settings.';
    case 'signup_disabled':
      return 'New account sign-up is disabled in Supabase Auth. Enable Allow new users to sign up in Authentication settings.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    default:
      return 'Sign-in failed. Please try again.';
  }
}

export function getAuthErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; message?: unknown };
    const code = typeof candidate.code === 'string' ? candidate.code : '';
    if (code) {
      const mapped = mapAuthError(code);
      if (mapped !== 'Sign-in failed. Please try again.') return mapped;
    }
    if (typeof candidate.message === 'string' && candidate.message.trim()) {
      const message = candidate.message.trim();
      const normalized = message.toLowerCase();
      if (normalized.includes('email provider') && normalized.includes('disabled')) {
        return mapAuthError('email_provider_disabled');
      }
      if (normalized.includes('signups') && normalized.includes('disabled')) {
        return mapAuthError('signup_disabled');
      }
      if (normalized.includes('email not confirmed')) return mapAuthError('email_not_confirmed');
      return message;
    }
  }
  return 'Sign-in failed. Please try again.';
}
