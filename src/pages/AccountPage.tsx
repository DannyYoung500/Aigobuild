import { useRef, useState, type FormEvent } from 'react';
import { Camera, LogOut, UserCircle2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageMediaBanner } from '../components/PageMediaBanner';
import { ProviderLogo } from '../components/ProviderLogo';
import { UserAvatar } from '../components/UserAvatar';
import accountPhoto from '../assets/images/docs_security_vault_1798542810929.jpg';
import { useApp } from '../context/AppContext';
import { validateDisplayName } from '../utils/validation';

export function AccountPage() {
  const { user, displayName, projects, navigate, updateAccountName, updateAccountAvatar, logout } = useApp();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [nameInput, setNameInput] = useState(displayName);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarSaving, setAvatarSaving] = useState(false);

  const handleAvatarChange = async (file: File) => {
    setError(null);
    setStatus(null);
    setAvatarSaving(true);
    try {
      await updateAccountAvatar(file);
      setStatus('Profile photo updated.');
    } catch (uploadErr) {
      setError(uploadErr instanceof Error ? uploadErr.message : 'Failed to upload profile photo.');
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const err = validateDisplayName(nameInput);
    setError(err);
    if (err || !user) return;
    setSaving(true);
    try {
      await updateAccountName(nameInput);
      setStatus('Display name updated.');
    } catch (saveErr) {
      setError(saveErr instanceof Error ? saveErr.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Account">
      <div className="max-w-2xl mx-auto px-4 sm:px-8 py-10 space-y-8">
        <PageMediaBanner
          compact
          eyebrow="Profile & Security"
          title="Your AigoBuild account"
          description="Manage your studio identity, linked sign-in providers, and synced workspace projects from one place."
          imageSrc={accountPhoto}
          imageAlt="Matte-black machined titanium vault block representing account security"
          logos={['google', 'supabase', 'github', 'stripe']}
        />
        {!user ? (
          <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-8 space-y-4">
            <UserCircle2 className="w-8 h-8 text-zinc-400" />
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold tracking-tight">You are browsing locally</h2>
              <p className="text-sm text-zinc-500 leading-relaxed">
                Projects created right now are stored in this browser. Sign in to sync projects, source files, and conversation history to your cloud account.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="h-10 px-5 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-sm font-medium"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => navigate('/signup')}
                className="h-10 px-5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-sm font-medium"
              >
                Create account
              </button>
            </div>
          </div>
        ) : (
          <>
            <section className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-2xl p-6 space-y-6">
              <div className="flex items-center gap-4">
                <div className="relative shrink-0">
                  <UserAvatar
                    photoUrl={user.photoURL}
                    name={displayName}
                    email={user.email}
                    size={64}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={avatarSaving}
                    aria-label="Change profile photo"
                    className="absolute -right-1 -bottom-1 h-7 w-7 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 inline-flex items-center justify-center shadow-sm disabled:opacity-60"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = '';
                      if (file) void handleAvatarChange(file);
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-display text-base font-semibold truncate">{displayName}</h2>
                  <p className="text-xs text-zinc-500 truncate">
                    {user.email} · {user.emailVerified ? 'Verified' : 'Unverified'}
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    {avatarSaving ? 'Uploading photo…' : 'JPG, PNG, WEBP or AVIF · Up to 5 MB'}
                  </p>
                </div>
              </div>

              <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
                <div>
                  <label htmlFor="account-name" className="block text-xs font-medium mb-1.5">
                    Display name
                  </label>
                  <input
                    id="account-name"
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-transparent text-sm"
                  />
                  {error && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{error}</p>}
                  {status && <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">{status}</p>}
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save profile'}
                </button>
              </form>
            </section>

            <section className="grid sm:grid-cols-2 gap-4">
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-5">
                <p className="text-xs text-zinc-500 mb-1">Synced projects</p>
                <p className="font-display text-2xl font-semibold tabular-nums">{projects.length}</p>
              </div>
              <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] rounded-xl p-5">
                <p className="text-xs text-zinc-500 mb-1.5">Sign-in provider</p>
                <div className="flex items-center gap-2">
                  <ProviderLogo
                    providerId={user.providerData[0]?.providerId === 'google.com' ? 'google' : 'auth'}
                    size={16}
                    bare
                  />
                  <p className="font-display text-sm font-semibold">
                    {user.providerData[0]?.providerId === 'google.com' ? 'Google Account' : 'Email & Password'}
                  </p>
                </div>
              </div>
            </section>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => void logout()}
                className="h-10 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-medium inline-flex items-center gap-2 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
