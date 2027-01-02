import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Loader2, MailCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ProviderLogo } from '../components/ProviderLogo';
import { useApp } from '../context/AppContext';
import { getAuthErrorMessage, validateLoginForm, validateSignUpForm } from '../utils/validation';
import landingHeroMonolith from '../assets/images/landing_hero_monolith_1798392391317.jpg';

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { navigate, loginWithGoogle, loginWithEmail, signUpWithEmail, resendSignupEmail } = useApp();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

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
          setVerificationEmail(email.trim().toLowerCase());
          setResendCooldown(60);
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
      // Supabase OAuth redirects the browser; do not race it with client navigation.
    } catch (err) {
      setFormError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!verificationEmail || resendCooldown > 0 || resending) return;
    setResendError(null);
    setResendNotice(null);
    setResending(true);
    try {
      await resendSignupEmail(verificationEmail);
      setResendCooldown(60);
      setResendNotice('A new confirmation link has been sent. Check your inbox.');
    } catch (err) {
      setResendError(getAuthErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const [heroImgFailed, setHeroImgFailed] = useState(false);

  if (verificationEmail) {
    return (
      <main className="min-h-screen bg-[#09090b] text-[#fafafa] flex items-center justify-center px-4 py-10">
        <section className="w-full max-w-md rounded-3xl border border-zinc-800 bg-[#111113] px-6 py-9 sm:px-9 sm:py-10 shadow-[0_24px_90px_rgba(0,0,0,0.5)] aigo-pop-in">
          <div className="flex justify-center items-center gap-2.5 font-display text-lg font-semibold tracking-tight">
            <BrandMark size={23} />
            <span>AigoBuild</span>
          </div>
          <div className="mx-auto mt-9 mb-6 flex h-20 w-20 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 shadow-[0_0_55px_rgba(139,92,246,0.2)]">
            <MailCheck className="h-9 w-9 text-violet-300" strokeWidth={1.7} />
          </div>
          <div className="text-center">
            <h1 className="font-display text-2xl sm:text-[1.8rem] font-semibold tracking-[-0.03em] leading-tight">
              Verify your email to start building
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Your AIgoBuild account has been created. We've sent a confirmation link to your email address. Click the link to activate your account, then sign in to access your workspace.
            </p>
            <div className="mt-5 inline-flex max-w-full items-center rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-200">
              <span className="truncate">{verificationEmail}</span>
            </div>
          </div>
          <a
            href="mailto:"
            className="mt-7 flex h-11 w-full items-center justify-center rounded-xl bg-[#fafafa] px-4 text-sm font-semibold text-[#09090b] transition-colors hover:bg-zinc-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            Open email app
          </a>
          <div className="mt-6 text-center text-sm leading-6 text-zinc-400">
            <p>Didn't receive the email? Check your spam folder or resend it.</p>
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resendCooldown > 0 || resending}
              className="mt-2 inline-flex min-h-8 items-center justify-center gap-2 font-medium text-violet-300 underline underline-offset-4 transition-colors hover:text-violet-200 disabled:cursor-not-allowed disabled:text-zinc-600 disabled:no-underline"
            >
              {resending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {resending ? 'Sending…' : resendCooldown > 0 ? `Resend email in ${resendCooldown}s` : 'Resend email'}
            </button>
          </div>
          {resendNotice && <p role="status" className="mt-3 text-center text-xs text-emerald-300">{resendNotice}</p>}
          {resendError && <p role="alert" className="mt-3 text-center text-xs text-rose-300">{resendError}</p>}
          <div className="mt-8 border-t border-zinc-800 pt-5 text-center">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex min-h-9 items-center gap-2 text-sm font-medium text-zinc-300 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Monochrome Architectural Showcase (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative flex-col justify-between p-10 xl:p-14 border-r border-zinc-800/90 bg-black overflow-hidden">
        {!heroImgFailed && (
          <img
            src={landingHeroMonolith}
            alt="Sculptural monochrome obsidian and brushed aluminum architecture"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/45 to-black/90"
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-tight text-[#fafafa] hover:opacity-85 transition-opacity"
          >
            <BrandMark size={19} />
            <span>AigoBuild</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-[#fafafa] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to overview
          </button>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-medium text-zinc-400">
              {isSignUp ? 'Create workspace account' : 'Studio sign in'}
            </p>
            <h2 className="font-display text-3xl xl:text-4xl font-semibold tracking-[-0.03em] leading-[1.1] text-balance text-[#fafafa]">
              Build, inspect, and refine real digital products in one workspace.
            </h2>
          </div>

          <ul className="divide-y divide-zinc-800/80 border-t border-b border-zinc-800/80 text-sm text-zinc-300">
            <li className="py-3 flex items-center gap-3">
              <span className="font-mono text-xs text-zinc-500 tabular-nums">01</span>
              <span>Plan mode and natural-language multi-file generation</span>
            </li>
            <li className="py-3 flex items-center gap-3">
              <span className="font-mono text-xs text-zinc-500 tabular-nums">02</span>
              <span>Live preview editing, checkpoints, and readable code diffs</span>
            </li>
            <li className="py-3 flex items-center gap-3">
              <span className="font-mono text-xs text-zinc-500 tabular-nums">03</span>
              <span>App Doctor diagnostics, Preview Testing, and ZIP export</span>
            </li>
          </ul>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-2 text-xs text-zinc-400">
            {[
              { id: 'groq', label: 'Groq' },
              { id: 'llama', label: 'Llama' },
              { id: 'gemini', label: 'Gemini' },
              { id: 'openai', label: 'OpenAI' },
              { id: 'anthropic', label: 'Claude' },
              { id: 'github', label: 'GitHub' },
              { id: 'vercel', label: 'Vercel' },
            ].map((b) => (
              <span key={b.id} className="inline-flex items-center gap-1.5 opacity-85">
                <ProviderLogo providerId={b.id} size={14} bare />
                <span>{b.label}</span>
              </span>
            ))}
          </div>
        </div>
      </aside>

      {/* Right Authentication Form */}
      <div className="flex-1 lg:col-span-6 xl:col-span-5 flex flex-col bg-[#09090b]">
        <header className="h-16 px-6 flex items-center justify-between border-b border-zinc-800/80 lg:hidden">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-[#fafafa] transition-colors"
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
          <div className="w-12" aria-hidden="true" />
        </header>

        <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md space-y-6 aigo-pop-in">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-[-0.025em]">
                {isSignUp ? 'Create your account' : 'Sign in to AigoBuild'}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {isSignUp
                  ? 'Save projects, source files, checkpoints, and chat history across devices.'
                  : 'Continue to your dashboard and active build workspaces.'}
              </p>
            </div>

            <div className="border border-zinc-800 bg-[#111113] rounded-2xl p-6 sm:p-7">
              {formNotice && (
                <div role="status" className="mb-5 p-3 rounded-lg border border-zinc-700 bg-zinc-900 text-xs text-zinc-100 leading-relaxed">
                  {formNotice}
                </div>
              )}
              {formError && (
                <div
                  role="alert"
                  className="mb-5 p-3 rounded-lg border border-zinc-700 bg-zinc-900 flex items-start gap-2.5 text-xs text-zinc-100 leading-relaxed"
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

              <div className="flex items-center gap-3 my-6 text-xs text-zinc-500">
                <span className="h-px flex-1 bg-zinc-800" />
                <span>or continue with email</span>
                <span className="h-px flex-1 bg-zinc-800" />
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
                {isSignUp && (
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium mb-1.5 text-zinc-300">
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-700 bg-[#0d0d10] text-sm text-[#fafafa] placeholder:text-zinc-600 focus:border-zinc-400 transition-colors"
                    />
                    {fieldErrors.displayName && (
                      <p className="mt-1 text-xs text-zinc-300">{fieldErrors.displayName}</p>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium mb-1.5 text-zinc-300">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-700 bg-[#0d0d10] text-sm text-[#fafafa] placeholder:text-zinc-600 focus:border-zinc-400 transition-colors"
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-zinc-300">{fieldErrors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium mb-1.5 text-zinc-300">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full h-10 px-3 rounded-lg border border-zinc-700 bg-[#0d0d10] text-sm text-[#fafafa] placeholder:text-zinc-600 focus:border-zinc-400 transition-colors"
                  />
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-zinc-300">{fieldErrors.password}</p>
                  )}
                </div>

                {isSignUp && (
                  <div>
                    <label htmlFor="auth-confirm" className="block text-xs font-medium mb-1.5 text-zinc-300">
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-700 bg-[#0d0d10] text-sm text-[#fafafa] placeholder:text-zinc-600 focus:border-zinc-400 transition-colors"
                    />
                    {fieldErrors.confirmPassword && (
                      <p className="mt-1 text-xs text-zinc-300">{fieldErrors.confirmPassword}</p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 rounded-lg bg-[#fafafa] text-[#09090b] text-sm font-semibold hover:bg-zinc-200 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isSignUp ? 'Create account' : 'Sign in'}
                </button>
              </form>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-400">
              <p>
                {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => navigate(isSignUp ? '/login' : '/signup')}
                  className="text-[#fafafa] font-medium underline underline-offset-4 hover:opacity-85 transition-opacity"
                >
                  {isSignUp ? 'Sign in' : 'Sign up'}
                </button>
              </p>
              <button
                type="button"
                onClick={() => navigate('/docs')}
                className="text-zinc-400 hover:text-[#fafafa] transition-colors"
              >
                Documentation
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
