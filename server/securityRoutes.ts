import { Router, type Request, type Response } from 'express';
import { tryExtractAuth } from './auth.ts';

export const securityRouter = Router();

/**
 * Returns ONLY boolean presence status for platform environment variables.
 * Never returns or logs secret values.
 */
securityRouter.get('/security/env-check', async (req: Request, res: Response) => {
  const auth = await tryExtractAuth(req);
  if (!auth) {
    res.status(401).json({ error: 'Authentication required to inspect server environment status.' });
    return;
  }
  const checks = [
    {
      key: 'GEMINI_API_KEY',
      label: 'Gemini AI Server Key',
      configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      scope: 'server',
      required: true,
    },
    {
      key: 'SUPABASE_URL',
      label: 'Supabase Project URL',
      configured: Boolean((process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)?.trim()),
      scope: 'server',
      required: true,
    },
    {
      key: 'SUPABASE_PUBLISHABLE_KEY',
      label: 'Supabase Publishable Key (Public Client)',
      configured: Boolean((process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY)?.trim()),
      scope: 'client',
      required: true,
    },
    {
      key: 'SUPABASE_SECRET_KEY',
      label: 'Supabase Server Secret Key',
      configured: Boolean((process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim()),
      scope: 'server-only',
      required: false,
    },
    {
      key: 'GITHUB_TOKEN',
      label: 'GitHub API Token',
      configured: Boolean(process.env.GITHUB_TOKEN?.trim()),
      scope: 'server-only',
      required: false,
    },
    {
      key: 'VERCEL_TOKEN',
      label: 'Vercel Deploy Token',
      configured: Boolean(process.env.VERCEL_TOKEN?.trim()),
      scope: 'server-only',
      required: false,
    },
    {
      key: 'OPENAI_API_KEY',
      label: 'OpenAI API Key',
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      scope: 'server-only',
      required: false,
    },
    {
      key: 'ANTHROPIC_API_KEY',
      label: 'Anthropic API Key',
      configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      scope: 'server-only',
      required: false,
    },
  ];

  // Confirm no server-only secret is accidentally prefixed with VITE_
  const leakedClientVars = Object.keys(process.env).filter(
    (name) =>
      name.startsWith('VITE_') &&
      /(SERVICE_ROLE|SECRET|PRIVATE_KEY|GEMINI_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|GITHUB_TOKEN|VERCEL_TOKEN)/i.test(
        name
      ) &&
      Boolean(process.env[name]?.trim())
  );

  res.json({
    checkedAt: Date.now(),
    checks,
    leakedClientVars,
  });
});
