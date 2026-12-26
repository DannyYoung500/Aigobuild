import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { useApp } from '../context/AppContext';
import { getAuthErrorMessage, mapAuthError, validateLoginForm, validateSignUpForm } from '../utils/validation';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { navigate, loginWithGoogle, loginWithEmail, signUpWithEmail } = useApp();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignUp = mode === 'signup';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormNotice(null);
    const errors = isSignUp
      ? validateSignUpForm({ displayName, email, password, confirmPassword })
      : validateLoginForm({ email, password });

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      if (isSignUp) {
        const result = await signUpWithEmail(displayName, email, password);
        if (result.confirmationRequired) {
          setFormNotice('Your account has been created. Check your inbox for the Supabase confirmation link, then return here to sign in.');
          setPassword('');
          setConfirmPassword('');
          return;
        }
      } else {
        await loginWithEmail(email, password);
      }
      navigate('/dashboard');
    } catch (err) {
      setFormError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setFormError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
      navigate('/dashboard');
    } catch (err) {
      setFormError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fafafa] dark:bg-[#09090b] text-[#09090b] dark:text-[#fafafa] flex flex-col">
      <header className="h-16 px-6 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-2 font-display text-sm font-semibold tracking-tight"
        >
          <BrandMark size={17} />
          AigoBuild
        </button>
        <div className="w-16" aria-hidden="true" />
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8">
          <h1 className="font-display text-2xl font-semibold tracking-tight mb-1.5">
            {isSignUp ? 'Create your account' : 'Sign in to AigoBuild'}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-6">
            {isSignUp
              ? 'Save projects, source files, and chat history across devices.'
              : 'Continue to your dashboard and active build workspaces.'}
          </p>

          {formNotice && (
            <div role="status" className="mb-5 p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 text-xs text-[#09090b] dark:text-zinc-100 leading-relaxed">
              {formNotice}
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="mb-5 p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 flex items-start gap-2.5 text-xs text-[#09090b] dark:text-zinc-100 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <GoogleSignInButton
            label="Continue with Google"
            disabled={submitting}
            onClick={() => void handleGoogle()}
            className="w-full"
          />

          <div className="flex items-center gap-3 my-6 text-xs text-zinc-400">
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
            <span>or</span>
            <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            {isSignUp && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex Mercer"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
                />
                {fieldErrors.displayName && (
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{fieldErrors.displayName}</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{fieldErrors.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{fieldErrors.password}</p>
              )}
            </div>

            {isSignUp && (
              <div>
                <label htmlFor="auth-confirm" className="block text-xs font-medium mb-1.5 text-zinc-700 dark:text-zinc-300">
                  Confirm password
                </label>
                <input
                  id="auth-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
                />
                {fieldErrors.confirmPassword && (
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-sm font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {isSignUp ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-zinc-500">
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <button
              type="button"
              onClick={() => navigate(isSignUp ? '/login' : '/signup')}
              className="text-[#09090b] dark:text-[#fafafa] font-medium underline underline-offset-4"
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
