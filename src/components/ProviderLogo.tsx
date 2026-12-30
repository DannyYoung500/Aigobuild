import { useId } from 'react';
import { Plug } from 'lucide-react';

/**
 * Resolves any provider name, AI model ID, or card brand into its canonical logo key.
 */
export function resolveProviderLogoId(input: string | null | undefined): string {
  const s = (input ?? '').trim().toLowerCase();
  if (!s) return 'custom';
  if (s.includes('paystack')) return 'paystack';
  if (s.includes('flutterwave')) return 'flutterwave';
  if (s.includes('stripe')) return 'stripe';
  if (s.includes('paypal')) return 'paypal';
  if (s.includes('visa')) return 'visa';
  if (s.includes('mastercard') || s.includes('master card')) return 'mastercard';
  if (s.includes('amex') || s.includes('american express')) return 'amex';
  if (s.includes('verve')) return 'verve';
  if (s === 'auto' || s.startsWith('auto ')) return 'auto';
  if (s === 'llama' || s.includes('meta-llama') || s.includes('llama-')) return 'llama';
  if (s.includes('deepseek')) return 'deepseek';
  if (s.includes('groq') || s.includes('gpt-oss') || s.includes('qwen') || s.includes('mixtral')) return 'groq';
  if (s.includes('gemini') || s.includes('google-ai')) return 'gemini';
  if (s.includes('openai') || s.startsWith('gpt-') || s.startsWith('o1') || s.startsWith('o3')) return 'openai';
  if (s.includes('anthropic') || s.includes('claude')) return 'anthropic';
  if (s.includes('github')) return 'github';
  if (s.includes('gitlab')) return 'gitlab';
  if (s.includes('vercel')) return 'vercel';
  if (s.includes('netlify')) return 'netlify';
  if (s.includes('cloudflare')) return 'cloudflare';
  if (s.includes('supabase')) return 'supabase';
  if (s.includes('postgres') || s === 'pg') return 'postgresql';
  if (s.includes('firebase')) return 'firebase';
  if (s.includes('gmail')) return 'gmail';
  if (s.includes('gdrive') || s.includes('drive')) return 'gdrive';
  if (s.includes('gdocs') || s.includes('docs')) return 'gdocs';
  if (s.includes('gsheets') || s.includes('sheets')) return 'gsheets';
  if (s.includes('gcalendar') || s.includes('calendar')) return 'gcalendar';
  if (s.includes('google')) return 'google';
  if (s.includes('figma')) return 'figma';
  if (s.includes('slack')) return 'slack';
  if (s.includes('discord')) return 'discord';
  if (s.includes('notion')) return 'notion';
  if (s.includes('linear')) return 'linear';
  if (s.includes('trello')) return 'trello';
  if (s.includes('resend') || s === 'email') return 'email';
  if (s.includes('shopify')) return 'shopify';
  if (s.includes('wordpress')) return 'wordpress';
  if (s.includes('hubspot')) return 'hubspot';
  if (s.includes('twilio')) return 'twilio';
  if (s.includes('sentry')) return 'sentry';
  if (s.includes('docker')) return 'docker';
  if (s.includes('aws') || s.includes('amazon')) return 'aws';
  if (s.includes('posthog') || s.includes('analytics')) return 'analytics';
  if (s.includes('clerk') || s.includes('auth')) return 'auth';
  if (s.includes('openapi') || s.includes('swagger')) return 'openapi';
  if (s.includes('owasp')) return 'owasp';
  if (s.includes('lighthouse') || s.includes('webvitals') || s.includes('vitals')) return 'lighthouse';
  if (s.includes('apple') || s === 'ios' || s.includes('safari')) return 'apple';
  if (s.includes('android')) return 'android';
  if (s.includes('playwright')) return 'playwright';
  if (s.includes('next')) return 'nextjs';
  if (s.includes('react')) return 'react';
  if (s.includes('typescript') || s === 'ts') return 'typescript';
  if (s.includes('tailwind')) return 'tailwind';
  if (s.includes('vite')) return 'vite';
  if (s.includes('node')) return 'nodejs';
  return s;
}

export function displayBrandLabel(input: string): string {
  const key = resolveProviderLogoId(input);
  switch (key) {
    case 'auto': return 'Auto (Groq)';
    case 'groq': return 'Groq';
    case 'gemini': return 'Google Gemini';
    case 'openai': return 'OpenAI';
    case 'anthropic': return 'Anthropic Claude';
    case 'stripe': return 'Stripe';
    case 'paystack': return 'Paystack';
    case 'paypal': return 'PayPal';
    case 'visa': return 'Visa';
    case 'mastercard': return 'Mastercard';
    case 'amex': return 'American Express';
    case 'verve': return 'Verve';
    case 'supabase': return 'Supabase';
    case 'postgresql': return 'PostgreSQL';
    case 'github': return 'GitHub';
    case 'vercel': return 'Vercel';
    case 'netlify': return 'Netlify';
    case 'cloudflare': return 'Cloudflare';
    case 'firebase': return 'Firebase';
    case 'figma': return 'Figma';
    case 'google': return 'Google';
    case 'gmail': return 'Gmail';
    case 'gdrive': return 'Google Drive';
    case 'gdocs': return 'Google Docs';
    case 'gsheets': return 'Google Sheets';
    case 'gcalendar': return 'Google Calendar';
    case 'slack': return 'Slack';
    case 'discord': return 'Discord';
    case 'notion': return 'Notion';
    case 'linear': return 'Linear';
    case 'trello': return 'Trello';
    case 'email': return 'Resend';
    case 'flutterwave': return 'Flutterwave';
    case 'shopify': return 'Shopify';
    case 'wordpress': return 'WordPress';
    case 'hubspot': return 'HubSpot';
    case 'twilio': return 'Twilio';
    case 'sentry': return 'Sentry';
    case 'docker': return 'Docker';
    case 'aws': return 'AWS';
    case 'nextjs': return 'Next.js';
    case 'react': return 'React';
    case 'typescript': return 'TypeScript';
    case 'tailwind': return 'Tailwind CSS';
    case 'vite': return 'Vite';
    case 'nodejs': return 'Node.js';
    case 'openapi': return 'OpenAPI 3.1';
    case 'owasp': return 'OWASP';
    case 'lighthouse': return 'Core Web Vitals';
    case 'apple': return 'iOS / Apple';
    case 'android': return 'Android';
    case 'playwright': return 'Playwright';
    case 'llama': return 'Meta Llama';
    case 'deepseek': return 'DeepSeek';
    case 'auth': return 'Auth';
    default: return input;
  }
}

export function ProviderLogo({
  providerId,
  size = 40,
  className = '',
  bare = false,
}: {
  providerId: string;
  size?: number;
  className?: string;
  bare?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const resolved = resolveProviderLogoId(providerId);
  const iconSize = bare ? size : Math.round(size * 0.56);

  const renderMark = () => {
    switch (resolved) {
      case 'github':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#181717] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
          </svg>
        );
      case 'vercel':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#000000] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="m12 2.5 10.5 18.5H1.5L12 2.5Z" />
          </svg>
        );
      case 'gitlab':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#E24329" d="M12 21.6 16.4 8.2H7.6L12 21.6Z" />
            <path fill="#FC6D26" d="M12 21.6 7.6 8.2H1.4L12 21.6Z" />
            <path fill="#FCA326" d="M1.4 8.2.1 12.2a.9.9 0 0 0 .3 1L12 21.6 1.4 8.2Z" />
            <path fill="#E24329" d="M1.4 8.2h6.2L5 1.1a.45.45 0 0 0-.86 0L1.4 8.2Z" />
            <path fill="#FC6D26" d="M12 21.6 16.4 8.2h6.2L12 21.6Z" />
            <path fill="#FCA326" d="m22.6 8.2 1.3 4a.9.9 0 0 1-.3 1L12 21.6 22.6 8.2Z" />
            <path fill="#E24329" d="M22.6 8.2h-6.2L19 1.1a.45.45 0 0 1 .86 0l2.74 7.1Z" />
          </svg>
        );
      case 'supabase':
      case 'storage':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#3ECF8E" d="M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579l.113 7.51c.014.985 1.259 1.408 1.873.636l9.262-11.653c1.093-1.375.113-3.403-1.645-3.403h-9.642z" />
            <path fill="#249361" d="M11.9 1.036c-.015-.986-1.26-1.41-1.874-.637L.764 12.05C-.33 13.427.65 15.455 2.409 15.455h9.579V1.036z" opacity="0.35" />
          </svg>
        );
      case 'postgresql':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <ellipse cx="12" cy="5.5" rx="8" ry="3.2" fill="#4169E1" />
            <path fill="#336791" d="M4 5.5v6c0 1.77 3.58 3.2 8 3.2s8-1.43 8-3.2v-6c0 1.77-3.58 3.2-8 3.2S4 7.27 4 5.5Z" />
            <path fill="#274E72" d="M4 11.5v6c0 1.77 3.58 3.2 8 3.2s8-1.43 8-3.2v-6c0 1.77-3.58 3.2-8 3.2s-8-1.43-8-3.2Z" />
          </svg>
        );
      case 'firebase':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#FFA000" d="M4.2 17.8 6.8 2.4a.6.6 0 0 1 1.1-.2l2.7 5.1 4.4-4.2a.6.6 0 0 1 1 .2l3.8 14.5-7.8 4.4-7.8-4.4Z" />
            <path fill="#F57C00" d="M12 22.2 4.2 17.8 10.6 7.3 12 22.2Z" />
            <path fill="#FFCA28" d="m19.8 17.8-3.5-9.7a.55.55 0 0 0-.9-.2L4.2 17.8 12 22.2l7.8-4.4Z" />
          </svg>
        );
      case 'google':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.82-.07-1.64-.22-2.44H12v4.62h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.8Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.93l-3.88-3c-1.08.72-2.46 1.15-4.06 1.15-3.12 0-5.76-2.11-6.7-4.94H1.29v3.1A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.3 14.28A7.2 7.2 0 0 1 4.92 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4.01-3.1Z" />
            <path fill="#EA4335" d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4.01 3.1C6.24 6.89 8.88 4.78 12 4.78Z" />
          </svg>
        );
      case 'gmail':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M2 6.8V19a1.5 1.5 0 0 0 1.5 1.5H6V11.3L2 8.2V6.8Z" />
            <path fill="#34A853" d="M22 6.8V19a1.5 1.5 0 0 1-1.5 1.5H18V11.3l4-3.1V6.8Z" />
            <path fill="#FBBC04" d="M18 11.3V5.4l2.2-1.6a1.4 1.4 0 0 1 2.2 1.1v3.3L18 11.3Z" />
            <path fill="#EA4335" d="M6 11.3V5.4l6 4.5 6-4.5v5.9l-6 4.5-6-4.5Z" />
            <path fill="#C5221F" d="M2 4.9a1.4 1.4 0 0 1 2.2-1.1L6 5.4v5.9L2 8.2V4.9Z" />
          </svg>
        );
      case 'gdrive':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#0066DA" d="m3.5 19.6 2.8-4.9h11.4l-2.8 4.9H3.5Z" />
            <path fill="#00AC47" d="M1.2 15.6 8.3 3.4l2.9 4.9L4.1 20.5 1.2 15.6Z" />
            <path fill="#EA4335" d="m14.9 19.6 2.8-4.9h5.1l-2.9 4.9h-5Z" />
            <path fill="#FFBA00" d="M15.7 3.4H8.3l6.6 11.3h7.9L15.7 3.4Z" />
            <path fill="#2684FC" d="M4.1 20.5h15.8l-2.2-3.9H6.3l-2.2 3.9Z" opacity="0.9" />
          </svg>
        );
      case 'gdocs':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M6 2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" />
            <path fill="#A1C2FA" d="M14.5 2v5.5H20L14.5 2Z" />
            <path fill="#FFFFFF" d="M8 11h8v1.6H8V11Zm0 3.2h8v1.6H8v-1.6Zm0 3.2h5.2V19H8v-1.6Z" />
          </svg>
        );
      case 'gsheets':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#0F9D58" d="M6 2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" />
            <path fill="#87CEAC" d="M14.5 2v5.5H20L14.5 2Z" />
            <path fill="#FFFFFF" d="M7.5 11h9v7.5h-9V11Zm1.4 1.4v1.6h2.4v-1.6H8.9Zm3.8 0v1.6h2.4v-1.6h-2.4Zm-3.8 3v1.7h2.4v-1.7H8.9Zm3.8 0v1.7h2.4v-1.7h-2.4Z" />
          </svg>
        );
      case 'gcalendar':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#E4E4E7" strokeWidth="1" />
            <path fill="#4285F4" d="M3 6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v2H3V6Z" />
            <path fill="#EA4335" d="M21 16v2a3 3 0 0 1-3 3h-2v-5h5Z" />
            <path fill="#FBBC04" d="M16 21H8v-5h8v5Z" />
            <path fill="#34A853" d="M3 16h5v5H6a3 3 0 0 1-3-3v-2Z" />
            <text x="12" y="15.2" textAnchor="middle" fontSize="7.4" fontWeight="700" fontFamily="system-ui, sans-serif" fill="#4285F4">31</text>
          </svg>
        );
      case 'slack':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#E01E5A" d="M6 15a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0v-5Z" />
            <path fill="#36C5F0" d="M9 6a2 2 0 1 1 2-2v2H9Zm0 1a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4h5Z" />
            <path fill="#2EB67D" d="M18 9a2 2 0 1 1 2 2h-2V9Zm-1 0a2 2 0 0 1-4 0V4a2 2 0 0 1 4 0v5Z" />
            <path fill="#ECB22E" d="M15 18a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 0 1 0-4h5a2 2 0 0 1 0 4h-5Z" />
          </svg>
        );
      case 'discord':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true">
            <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
          </svg>
        );
      case 'notion':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#111111] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="M4.46 4.02c.78.63 1.07.59 2.54.49l13.8-.83c.29 0 .05-.29-.05-.34l-2.3-1.66c-.44-.34-1.02-.73-2.15-.63L2.95 2.02c-.49.05-.59.29-.39.49l1.9 1.51Zm.83 3.22v14.54c0 .78.39 1.07 1.27 1.02l15.17-.88c.88-.05.98-.59.98-1.22V6.27c0-.63-.24-.98-.78-.93L6.07 6.27c-.59.05-.78.34-.78.97Zm14.98.78c.1.44 0 .88-.44.93l-.73.15v10.74c-.63.34-1.22.54-1.71.54-.78 0-.98-.24-1.56-.98l-4.78-7.51v7.27l1.51.34s0 .88-1.22.88l-3.37.2c-.1-.2 0-.68.34-.78l.88-.24V9.45L7.63 9.35c-.1-.44.15-1.07.83-1.12l3.61-.24 4.98 7.61V8.81l-1.27-.15c-.1-.54.29-.93.78-.98l3.71-.24Z" />
          </svg>
        );
      case 'linear':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#5E6AD2" d="M2.28 13.72a10.02 10.02 0 0 0 8 8l-8-8Zm-.22-2.66 10.88 10.88a9.9 9.9 0 0 0 2.02-.57L2.63 9.04c-.26.64-.45 1.32-.57 2.02Zm1.54-3.7 13.04 13.04c.56-.34 1.09-.74 1.57-1.19L4.79 5.79c-.45.48-.85 1.01-1.19 1.57ZM6.39 4.26A9.97 9.97 0 0 1 21.74 19.6L6.39 4.26Z" />
          </svg>
        );
      case 'trello':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="3.2" fill="#0079BF" />
            <rect x="5" y="5" width="5.6" height="12" rx="1.2" fill="#FFFFFF" />
            <rect x="13.4" y="5" width="5.6" height="7.6" rx="1.2" fill="#FFFFFF" />
          </svg>
        );
      case 'openai':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#10A37F] dark:text-[#19C37D]" fill="currentColor" aria-hidden="true">
            <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365 2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
          </svg>
        );
      case 'gemini':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <defs>
              <linearGradient id={`gemini-${uid}`} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#4285F4" />
                <stop offset="50%" stopColor="#9B72CB" />
                <stop offset="100%" stopColor="#D96570" />
              </linearGradient>
            </defs>
            <path fill={`url(#gemini-${uid})`} d="M12 1.5C12.35 7.45 16.55 11.65 22.5 12c-5.95.35-10.15 4.55-10.5 10.5-.35-5.95-4.55-10.15-10.5-10.5C7.45 11.65 11.65 7.45 12 1.5Z" />
          </svg>
        );
      case 'auto':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <defs>
              <linearGradient id={`auto-${uid}`} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#8B5CF6" />
                <stop offset="55%" stopColor="#F55036" />
                <stop offset="100%" stopColor="#FB923C" />
              </linearGradient>
            </defs>
            <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill={`url(#auto-${uid})`} fillOpacity="0.18" stroke={`url(#auto-${uid})`} strokeWidth="1.75" />
            <path fill={`url(#auto-${uid})`} d="M13.2 5.6 7.5 13h3.9l-.6 5.4 5.7-7.4h-3.9l.6-5.4Z" />
          </svg>
        );
      case 'groq':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#F55036" />
            <path
              d="M12.2 6.8a5.2 5.2 0 1 0 5.2 5.2v-1.2h-2.1V12a3.1 3.1 0 1 1-3.1-3.1c1.1 0 2 .55 2.58 1.38l1.73-1.22A5.18 5.18 0 0 0 12.2 6.8Zm3.1 5.2v3.6a2.3 2.3 0 0 1-2.3 2.3h-1.8V20H13a4.4 4.4 0 0 0 4.4-4.4V12h-2.1Z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'anthropic':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#D97757" aria-hidden="true">
            <path d="M12 2.2 13.6 9l5.7-4.1-3.3 6.2 6.7 1.5-6.7 1.5 3.3 6.2-5.7-4.1L12 22l-1.6-6.8-5.7 4.1 3.3-6.2-6.7-1.5 6.7-1.5-3.3-6.2 5.7 4.1L12 2.2Z" />
          </svg>
        );
      case 'stripe':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#635BFF" aria-hidden="true">
            <path d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.591-7.305z" />
          </svg>
        );
      case 'paystack':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2" y="3" width="20" height="3.4" rx="0.8" fill="#00C3F7" />
            <rect x="2" y="8.2" width="20" height="3.4" rx="0.8" fill="#00C3F7" />
            <rect x="2" y="13.4" width="20" height="3.4" rx="0.8" fill="#00C3F7" />
            <rect x="2" y="18.6" width="11.5" height="3.4" rx="0.8" fill="#00C3F7" />
          </svg>
        );
      case 'flutterwave':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#F5A623" d="M3 16.5C3 11 7.6 6.2 13.8 5.2c1.2-.2 2.2.8 1.9 2-.7 2.8-2.9 5-5.9 5.9 3.6-.3 6.9 1.6 8.3 4.8.5 1.1-.4 2.2-1.6 2.1-4.8-.3-9.3 1-11.9 1-1 0-1.6-.7-1.6-1.7v-2.8Z" />
            <path fill="#009B72" d="M10.2 11.4c3.4-.9 6.6-.4 9.5 1.6 1 .7.7 2.3-.5 2.6-3 .7-6.3.1-9-1.8-.9-.6-.8-2.1 0-2.4Z" opacity="0.85" />
          </svg>
        );
      case 'visa':
        return (
          <svg width={Math.round(iconSize * 1.45)} height={iconSize} viewBox="0 0 48 16" aria-hidden="true">
            <text x="24" y="12.5" textAnchor="middle" fontFamily="system-ui, -apple-system, sans-serif" fontSize="13.5" fontWeight="800" fontStyle="italic" letterSpacing="0.8" className="fill-[#1A1F71] dark:fill-[#fafafa]">
              VISA
            </text>
          </svg>
        );
      case 'mastercard':
        return (
          <svg width={Math.round(iconSize * 1.25)} height={iconSize} viewBox="0 0 32 20" aria-hidden="true">
            <circle cx="12" cy="10" r="8" fill="#EB001B" />
            <circle cx="20" cy="10" r="8" fill="#F79E1B" />
            <path fill="#FF5F00" d="M16 3.7a8 8 0 0 1 0 12.6 8 8 0 0 1 0-12.6Z" />
          </svg>
        );
      case 'amex':
        return (
          <svg width={Math.round(iconSize * 1.25)} height={iconSize} viewBox="0 0 32 20" aria-hidden="true">
            <rect x="1" y="1" width="30" height="18" rx="2.5" fill="#006FCF" />
            <text x="16" y="13" textAnchor="middle" fontFamily="system-ui, -apple-system, sans-serif" fontSize="7.2" fontWeight="800" letterSpacing="0.4" fill="#FFFFFF">
              AMEX
            </text>
          </svg>
        );
      case 'verve':
        return (
          <svg width={Math.round(iconSize * 1.35)} height={iconSize} viewBox="0 0 36 20" aria-hidden="true">
            <rect x="1" y="1" width="34" height="18" rx="2.5" fill="#00425F" />
            <circle cx="7.5" cy="10" r="3.6" fill="#EE312A" />
            <text x="22" y="12.6" textAnchor="middle" fontFamily="system-ui, -apple-system, sans-serif" fontSize="7.4" fontWeight="700" fill="#FFFFFF">
              Verve
            </text>
          </svg>
        );
      case 'paypal':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#003087" d="M7.2 20.6H4.1a.6.6 0 0 1-.6-.7L6.2 3.4a.9.9 0 0 1 .9-.7h6.7c2.9 0 4.6 1.5 4.2 4.3-.4 3.2-2.6 4.9-5.8 4.9H9.5l-1.4 8a.8.8 0 0 1-.9.7Z" />
            <path fill="#0079C1" d="M9.6 21.3H6.9a.5.5 0 0 1-.5-.6l2.2-13a.8.8 0 0 1 .8-.6h5.4c2.6 0 4.1 1.3 3.7 3.9-.4 2.9-2.4 4.4-5.2 4.4h-2.1l-1 5.3a.7.7 0 0 1-.6.6Z" opacity="0.92" />
          </svg>
        );
      case 'figma':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#F24E1E" d="M8 2h4v6H8a3 3 0 0 1 0-6Z" />
            <path fill="#FF7262" d="M12 2h4a3 3 0 0 1 0 6h-4V2Z" />
            <path fill="#A259FF" d="M8 8h4v6H8a3 3 0 0 1 0-6Z" />
            <path fill="#1ABCFE" d="M15 8a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" />
            <path fill="#0ACF83" d="M8 14h4v3a3 3 0 1 1-4-3Z" />
          </svg>
        );
      case 'netlify':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#00C7B7" d="M12 2 22 12 12 22 2 12 12 2Z" />
            <path fill="#FFFFFF" d="M9 12.2 12 8l3 4.2-3 4.2-3-4.2Z" />
          </svg>
        );
      case 'cloudflare':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#F38020" d="M16.5 16.5H6.2a3.7 3.7 0 0 1-.6-7.35A5.3 5.3 0 0 1 15.8 8.3a3.6 3.6 0 0 1 .7 8.2Z" />
            <path fill="#FAAE40" d="M18.4 16.5H15a2.6 2.6 0 0 1 .8-5.08 3.2 3.2 0 0 1 5.6 2.18 2.9 2.9 0 0 1-3 2.9Z" />
          </svg>
        );
      case 'shopify':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#95BF47" d="M18.5 6.5 16 6c-.1-1.7-1.4-3-3-3s-2.9 1.3-3 3l-2.5.5L5.5 21h13l2-14.5Z" />
            <path fill="#5E8E3E" d="M16 6l2.5.5L20.5 21H16V6Z" opacity="0.55" />
            <path fill="#FFFFFF" d="M12.6 10.6c-1.1-.3-1.4-.6-1.4-1 0-.5.4-.9 1.2-.9.6 0 1.2.2 1.6.5l.4-1.3c-.4-.3-1.1-.5-1.9-.5-1.7 0-2.8 1-2.8 2.3 0 1.2.8 1.9 2.1 2.2 1 .3 1.3.6 1.3 1.1 0 .6-.5 1-1.4 1-.7 0-1.4-.2-2-.6l-.4 1.3c.5.4 1.3.6 2.2.6 1.9 0 3-.9 3-2.4 0-1.2-.7-1.9-1.9-2.3Z" />
          </svg>
        );
      case 'wordpress':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#21759B" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-8.2 10c0-1.2.26-2.34.72-3.37L8.5 19.5A8.2 8.2 0 0 1 3.8 12Zm8.2 8.2a8.2 8.2 0 0 1-2.31-.33l2.45-7.12 2.51 6.88A8.2 8.2 0 0 1 12 20.2Zm1.13-12.02c.49-.03.93-.08.93-.08.44-.05.39-.7-.05-.67 0 0-1.32.1-2.17.1-.8 0-2.14-.1-2.14-.1-.44-.03-.49.64-.05.67 0 0 .41.05.85.08l1.26 3.45-1.77 5.31-2.95-8.76c.49-.03.93-.08.93-.08.44-.05.39-.7-.05-.67 0 0-1.32.1-2.17.1H5.8A8.2 8.2 0 0 1 17.55 6.8c-.75.05-1.28.65-1.28 1.38 0 .64.37 1.18.77 1.82.3.52.65 1.18.65 2.14 0 .67-.26 1.44-.59 2.52l-.77 2.58-2.8-8.32-.4-.74Z" />
          </svg>
        );
      case 'hubspot':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
            <path d="M16.5 9.2V6.3a1.9 1.9 0 1 0-1.6 0v2.9a4.6 4.6 0 0 0-2.2 1.1L7.3 6.2a2.2 2.2 0 1 0-.9 1.3l5.3 4a4.6 4.6 0 1 0 4.8-2.3Zm-.8 7a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
          </svg>
        );
      case 'twilio':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="#F22F46" />
            <circle cx="9.2" cy="9.2" r="2" fill="#FFFFFF" />
            <circle cx="14.8" cy="9.2" r="2" fill="#FFFFFF" />
            <circle cx="9.2" cy="14.8" r="2" fill="#FFFFFF" />
            <circle cx="14.8" cy="14.8" r="2" fill="#FFFFFF" />
          </svg>
        );
      case 'sentry':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#362D59] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="M13.9 2.6a2.1 2.1 0 0 0-3.6 0L2.5 16.1a2.1 2.1 0 0 0 1.8 3.2h3.1a7 7 0 0 0-.2-1.8H4.3L12.1 4l6.2 10.7H15a4 4 0 0 0-3.2-3.9L10.3 13a1.9 1.9 0 0 1 2.4 1.8v4.5h3.1v-2.8h4a2.1 2.1 0 0 0 1.8-3.2L13.9 2.6Z" />
          </svg>
        );
      case 'docker':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#2496ED" aria-hidden="true">
            <path d="M4 11h2.4v2.3H4V11Zm3 0h2.4v2.3H7V11Zm3 0h2.4v2.3H10V11Zm3 0h2.4v2.3H13V11Zm-6-3h2.4v2.3H7V8Zm3 0h2.4v2.3H10V8Zm3 0h2.4v2.3H13V8Zm0-3h2.4v2.3H13V5Zm8.4 6.5c-.6-.4-1.7-.5-2.6-.3-.1-.9-.7-1.7-1.5-2.3l-.3-.2-.2.3c-.4.7-.5 1.9-.1 2.8-.4.2-1 .5-1.9.5H2.1l-.1.6c-.1 2.1.6 4.4 2.2 5.9 1.4 1.3 3.4 2 5.8 2 5.4 0 9.4-2.5 11.2-7 .8 0 2.3 0 3.1-1.6l.2-.4-.3-.3h-2.8Z" />
          </svg>
        );
      case 'aws':
        return (
          <svg width={Math.round(iconSize * 1.2)} height={iconSize} viewBox="0 0 32 24" aria-hidden="true">
            <text x="16" y="13" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="10.5" fontWeight="800" className="fill-[#232F3E] dark:fill-[#fafafa]">AWS</text>
            <path d="M6 17c5.8 3.6 14.2 3.6 20 0" stroke="#FF9900" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <path d="M23.5 16.3l2.9.4-.9 2.7" stroke="#FF9900" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        );
      case 'nextjs':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#09090b] dark:text-[#fafafa]" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="currentColor" />
            <path d="M9 16.5V8l8.6 10.6" stroke={bare ? '#71717a' : '#fafafa'} strokeWidth="1.9" fill="none" className="stroke-white dark:stroke-[#09090b]" />
            <path d="M15.4 8v4.6" strokeWidth="1.8" className="stroke-white dark:stroke-[#09090b]" />
          </svg>
        );
      case 'react':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="2" fill="#61DAFB" />
            <ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="#61DAFB" strokeWidth="1.4" />
            <ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="#61DAFB" strokeWidth="1.4" transform="rotate(60 12 12)" />
            <ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="#61DAFB" strokeWidth="1.4" transform="rotate(120 12 12)" />
          </svg>
        );
      case 'typescript':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="2" y="2" width="20" height="20" rx="3" fill="#3178C6" />
            <text x="14.2" y="18.2" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="9.8" fontWeight="800" fill="#FFFFFF">TS</text>
          </svg>
        );
      case 'tailwind':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#38BDF8" aria-hidden="true">
            <path d="M12 6c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.31.74 1.91 1.35.98 1 2.09 2.15 4.59 2.15 2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.3-.74-1.91-1.35C15.61 7.15 14.5 6 12 6ZM7 12c-2.67 0-4.33 1.33-5 4 1-1.33 2.17-1.83 3.5-1.5.76.19 1.3.74 1.91 1.35C8.39 16.85 9.5 18 12 18c2.67 0 4.33-1.33 5-4-1 1.33-2.17 1.83-3.5 1.5-.76-.19-1.3-.74-1.91-1.35C10.61 13.15 9.5 12 7 12Z" />
          </svg>
        );
      case 'vite':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#646CFF" d="M22 4.5 12.6 21a.7.7 0 0 1-1.2 0L2 4.5a.7.7 0 0 1 .7-1l9.3 1.7 9.3-1.7a.7.7 0 0 1 .7 1Z" />
            <path fill="#FFD62E" d="M15.8 2 9.4 3.3l-.5 7 3-.7-.8 4 2.1-.6-.8 5.2L17 9.4l-2.6.6L15.8 2Z" />
          </svg>
        );
      case 'nodejs':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#539E43" d="M12 2 3.3 7v10L12 22l8.7-5V7L12 2Zm0 3.2 5.9 3.4v6.8L12 18.8l-5.9-3.4V8.6L12 5.2Z" />
          </svg>
        );
      case 'email':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#18181b] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="M18.613 2H5.387C3.516 2 2 3.516 2 5.387v13.226C2 20.484 3.516 22 5.387 22h13.226C20.484 22 22 20.484 22 18.613V5.387C22 3.516 20.484 2 18.613 2ZM17 17h-2.4l-2.8-3.8H9.6V17H7.5V7h4.7c2.4 0 4 1.3 4 3.2 0 1.4-.8 2.5-2.2 2.9L17 17Zm-4.9-5.7c1.2 0 1.9-.5 1.9-1.3s-.7-1.2-1.9-1.2H9.6v2.5h2.5Z" />
          </svg>
        );
      case 'analytics':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="11" width="4" height="8" rx="1" fill="#F54E00" />
            <rect x="10" y="5" width="4" height="14" rx="1" fill="#1D4AFF" />
            <rect x="17" y="9" width="4" height="10" rx="1" fill="#F9BD2B" />
          </svg>
        );
      case 'auth':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#6C47FF" aria-hidden="true">
            <path d="M12 2a10 10 0 1 0 7.07 17.07l-2.83-2.83A6 6 0 1 1 16.24 7.76l2.83-2.83A9.97 9.97 0 0 0 12 2Zm0 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" />
          </svg>
        );
      case 'openapi':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="#85EA2D" />
            <path d="M8.5 8.5c-1.2 0-1.6.7-1.6 1.7 0 .9-.3 1.4-1.1 1.6v.4c.8.2 1.1.7 1.1 1.6 0 1 .4 1.7 1.6 1.7h.7v-1.2h-.4c-.5 0-.6-.3-.6-.9 0-.8-.3-1.2-.8-1.4.5-.2.8-.6.8-1.4 0-.6.1-.9.6-.9h.4V8.5h-.7Zm7 0h-.7v1.2h.4c.5 0 .6.3.6.9 0 .8.3 1.2.8 1.4-.5.2-.8.6-.8 1.4 0 .6-.1.9-.6.9h-.4v1.2h.7c1.2 0 1.6-.7 1.6-1.7 0-.9.3-1.4 1.1-1.6v-.4c-.8-.2-1.1-.7-1.1-1.6 0-1-.4-1.7-1.6-1.7Zm-4.8 2.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Zm2.6 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z" fill="#173647" />
          </svg>
        );
      case 'owasp':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 4 5.5v6c0 5 3.4 9.5 8 10.8 4.6-1.3 8-5.8 8-10.8v-6L12 2Z" fill="#0093E9" />
            <path d="M12 5.2 6.8 7.5v4c0 3.5 2.2 6.7 5.2 7.7 3-1 5.2-4.2 5.2-7.7v-4L12 5.2Zm0 3.1a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4Z" fill="#ffffff" />
          </svg>
        );
      case 'lighthouse':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2 8.2 5.5V9h7.6V5.5L12 2Z" fill="#F44B21" />
            <path d="M8.5 9.5 7 21h10l-1.5-11.5h-7Z" fill="#E34F26" />
            <path d="M12 9.5v11.5h5l-1.5-11.5H12Z" fill="#F97316" />
            <path d="M8 13.5 16 12v2.4L7.7 16l.3-2.5Z" fill="#ffffff" />
            <path d="M10.2 5.8h3.6v2.2h-3.6z" fill="#FEF08A" />
          </svg>
        );
      case 'apple':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" className="text-[#18181b] dark:text-[#fafafa]" fill="currentColor" aria-hidden="true">
            <path d="M16.36 12.69c-.02-2.1 1.72-3.12 1.8-3.17-.98-1.44-2.51-1.63-3.05-1.65-1.3-.13-2.54.77-3.2.77-.66 0-1.68-.75-2.76-.73-1.42.02-2.73.83-3.46 2.1-1.48 2.57-.38 6.37 1.06 8.46.7 1.02 1.54 2.16 2.64 2.12 1.06-.04 1.46-.68 2.74-.68 1.28 0 1.64.68 2.76.66 1.14-.02 1.86-1.04 2.56-2.06.8-1.18 1.13-2.32 1.15-2.38-.03-.01-2.22-.85-2.24-3.37ZM14.27 6.49c.59-.71.98-1.7.87-2.69-.84.03-1.87.56-2.47 1.27-.54.63-1.02 1.64-.89 2.6.94.07 1.9-.48 2.49-1.18Z" />
          </svg>
        );
      case 'android':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="#3DDC84" aria-hidden="true">
            <path d="M16.53 8.05 17.8 5.86a.4.4 0 1 0-.7-.4l-1.3 2.24a7.7 7.7 0 0 0-7.6 0L6.9 5.46a.4.4 0 1 0-.7.4l1.27 2.19A6.95 6.95 0 0 0 4 14h16a6.95 6.95 0 0 0-3.47-5.95ZM9 12a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Zm6 0a.9.9 0 1 1 0-1.8.9.9 0 0 1 0 1.8Z" />
            <rect x="4" y="15.2" width="16" height="3.2" rx="1.6" fill="#3DDC84" opacity="0.3" />
          </svg>
        );
      case 'playwright':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6.5c3.5-.8 6.5-.8 10 0v5.3c0 3.7-2.3 6.4-5 7.2-2.7-.8-5-3.5-5-7.2V6.5Z" fill="#2EAD33" />
            <path d="M11 8.5c3.5-.8 6.5-.8 10 0v5.3c0 3.7-2.3 6.4-5 7.2-2.7-.8-5-3.5-5-7.2V8.5Z" fill="#E2574C" />
            <path d="M13.3 13.5c.7 0 1.2.4 1.2.9m3.8-.9c.7 0 1.2.4 1.2.9M14.2 16.5c1.1.9 2.7.9 3.8 0" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </svg>
        );
      case 'llama':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.6 17.5c-2.5 0-4.1-2-4.1-5.1 0-3.5 1.8-6.4 4.2-6.4 1.9 0 3.1 1.5 4.4 3.7l.9 1.6.9-1.6c1.3-2.2 2.5-3.7 4.4-3.7 2.4 0 4.2 2.9 4.2 6.4 0 3.1-1.6 5.1-4.1 5.1-1.8 0-3-1.3-4.3-3.5l-1.1-1.8-1.1 1.8c-1.3 2.2-2.5 3.5-4.3 3.5Zm0-2.1c.8 0 1.4-.6 2.4-2.2l1.6-2.7-.4-.7c-.9-1.4-1.6-1.9-2.4-1.9-1.2 0-2.2 1.7-2.2 4.1 0 2.1.7 3.4 1 3.4Zm10.8 0c.3 0 1-1.3 1-3.4 0-2.4-1-4.1-2.2-4.1-.8 0-1.5.5-2.4 1.9l-.4.7 1.6 2.7c1 1.6 1.6 2.2 2.4 2.2Z" fill="#0668E1" />
          </svg>
        );
      case 'deepseek':
        return (
          <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3C7 3 3 6.8 3 11.4c0 3.3 2.1 6.2 5.2 7.5l-.4 2.3 3-1.4c.4 0 .8.1 1.2.1 5 0 9-3.8 9-8.5S17 3 12 3Z" fill="#4D6BFE" />
            <circle cx="9.2" cy="11" r="1.2" fill="#fff" />
            <circle cx="14.8" cy="11" r="1.2" fill="#fff" />
            <path d="M9.5 14.3c1.4 1 3.6 1 5 0" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </svg>
        );
      default:
        return <Plug className="text-zinc-700 dark:text-zinc-200" style={{ width: iconSize * 0.85, height: iconSize * 0.85 }} />;
    }
  };

  if (bare) {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 ${className}`}
        role="img"
        aria-label={displayBrandLabel(resolved)}
      >
        {renderMark()}
      </span>
    );
  }

  return (
    <div
      className={`rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#1a1a1f] inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={displayBrandLabel(resolved)}
    >
      {renderMark()}
    </div>
  );
}

export function BrandChip({
  brand,
  label,
  size = 15,
  className = '',
}: {
  brand: string;
  label?: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111113] px-2.5 py-1 text-xs text-zinc-200 ${className}`}
    >
      <ProviderLogo providerId={brand} size={size} bare />
      <span>{label ?? displayBrandLabel(brand)}</span>
    </span>
  );
}
