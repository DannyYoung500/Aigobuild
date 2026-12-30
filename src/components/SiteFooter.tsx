import { useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandMark } from './BrandMark';
import { ProviderLogo } from './ProviderLogo';

type LegalModal = 'privacy' | 'terms' | 'contact' | null;

const LEGAL_CONTENT: Record<
  Exclude<LegalModal, null>,
  { title: string; subtitle: string; body: string[] }
> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How AigoBuild handles your account, projects, and connected tools.',
    body: [
      'AigoBuild stores account profile data, project metadata, generated source files, and conversation history solely to operate your workspace and synchronize your apps across devices.',
      'Connected third-party tool credentials and API keys are encrypted on the server and are never exposed in client-side browser bundles. AI prompts only include connected tool context when you explicitly authorize or attach it.',
      'Preview screenshots are stored strictly under your user and project scope. You can delete screenshots, projects, or disconnect any integration at any time from your workspace settings.',
    ],
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'Key terms governing your use of the AigoBuild platform.',
    body: [
      'You retain ownership of the applications, source code, and content you create with AigoBuild. You are responsible for reviewing generated code and verifying security, licensing, and compliance before deploying to production.',
      'Do not use AigoBuild to build malicious software, bypass access controls, abuse upstream AI or third-party provider APIs, or violate applicable law.',
      'Service availability, third-party integrations, and AI model outputs depend on external providers configured for your workspace. Features may evolve as the platform improves.',
    ],
  },
  contact: {
    title: 'Contact & Support',
    subtitle: 'Need help with a project, integration, or account issue?',
    body: [
      'For workspace troubleshooting, check the Documentation guides first — they cover Plan vs. Build mode, live preview capture, visual editing, and connector setup.',
      'To report platform issues or reach the AigoBuild team, use your account email inside Integrations or Documentation support channels and include the affected project name so we can investigate quickly.',
    ],
  },
};

export function SiteFooter({ compact = false }: { compact?: boolean }) {
  const { navigate } = useApp();
  const [legalModal, setLegalModal] = useState<LegalModal>(null);
  const year = new Date().getFullYear();

  const scrollToLandingSection = (id: string) => {
    if (window.location.pathname === '/') {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    } else {
      navigate('/');
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 90);
    }
  };

  return (
    <footer className="mt-auto border-t border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#09090b] text-zinc-600 dark:text-zinc-400">
      <div
        className={`max-w-[1280px] mx-auto px-5 sm:px-8 lg:px-10 ${
          compact ? 'py-10 space-y-8' : 'py-16 space-y-12'
        }`}
      >
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
          {/* Brand */}
          <div className="lg:col-span-4 space-y-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2.5 font-display text-[15px] font-semibold tracking-tight text-[#09090b] dark:text-[#fafafa] hover:opacity-80 transition-opacity"
            >
              <BrandMark size={18} />
              <span>AigoBuild</span>
            </button>
            <p className="text-sm leading-relaxed max-w-sm text-zinc-500 dark:text-zinc-400">
              An AI-powered platform for building websites, web applications, and digital products from natural-language instructions.
            </p>
          </div>

          {/* Product */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa] tracking-tight">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/workspace')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  AI Workspace
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/templates')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Template Gallery
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/pricing')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Pricing
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToLandingSection('what-you-build')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  What You Can Build
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  My Studio
                </button>
              </li>
            </ul>
          </div>

          {/* Features */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa] tracking-tight">
              Features
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToLandingSection('features')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Platform Capabilities
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToLandingSection('how-it-works')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  How It Works
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/doctor')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  App Doctor
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/deployments')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Deployments
                </button>
              </li>
            </ul>
          </div>

          {/* Documentation */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa] tracking-tight">
              Documentation
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/docs')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Guides &amp; Reference
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/integrations')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Integrations
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/testing')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Testing &amp; Checks
                </button>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold text-[#09090b] dark:text-[#fafafa] tracking-tight">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => setLegalModal('contact')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Contact
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
                >
                  Terms of Service
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex flex-wrap items-center gap-4">
            <p className="tabular-nums">&copy; {year} AigoBuild. All rights reserved.</p>
            <div className="flex items-center gap-2.5 opacity-80" aria-label="Supported platforms">
              <ProviderLogo providerId="groq" size={13} bare />
              <ProviderLogo providerId="gemini" size={13} bare />
              <ProviderLogo providerId="openai" size={13} bare />
              <ProviderLogo providerId="anthropic" size={13} bare />
              <ProviderLogo providerId="supabase" size={13} bare />
              <ProviderLogo providerId="github" size={13} bare />
              <ProviderLogo providerId="vercel" size={12} bare />
              <ProviderLogo providerId="stripe" size={13} bare />
              <ProviderLogo providerId="paystack" size={13} bare />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalModal('privacy')}
              className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('terms')}
              className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => setLegalModal('contact')}
              className="hover:text-[#09090b] dark:hover:text-[#fafafa] transition-colors"
            >
              Support
            </button>
          </div>
        </div>
      </div>

      {legalModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={LEGAL_CONTENT[legalModal].title}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#09090b] dark:text-[#fafafa]">
                  {LEGAL_CONTENT[legalModal].title}
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {LEGAL_CONTENT[legalModal].subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-[#09090b] dark:hover:text-[#fafafa] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-5 space-y-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
              {LEGAL_CONTENT[legalModal].body.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="h-9 px-4 rounded-lg bg-[#09090b] dark:bg-[#fafafa] text-[#fafafa] dark:text-[#09090b] text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
