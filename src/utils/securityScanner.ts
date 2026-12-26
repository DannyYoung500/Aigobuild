import type { ProjectFile } from '../types';

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low';
export type SecurityCategory =
  | 'secrets'
  | 'xss'
  | 'rls'
  | 'api'
  | 'auth'
  | 'dependencies';

export interface SecurityFinding {
  id: string;
  severity: SecuritySeverity;
  category: SecurityCategory;
  title: string;
  file: string;
  line: number;
  snippet: string;
  remediation: string;
}

export interface SecurityScanReport {
  ranAt: number;
  score: number;
  findings: SecurityFinding[];
  counts: Record<SecuritySeverity, number>;
  scannedFiles: number;
}

interface PatternRule {
  id: string;
  severity: SecuritySeverity;
  category: SecurityCategory;
  title: string;
  regex: RegExp;
  fileFilter?: RegExp;
  remediation: string;
  redactSnippet?: boolean;
}

const RULES: PatternRule[] = [
  {
    id: 'secret-openai',
    severity: 'critical',
    category: 'secrets',
    title: 'Potential OpenAI API key exposed in source',
    regex: /\bsk-[A-Za-z0-9_-]{24,}\b/,
    remediation: 'Move API keys to server-side environment variables and proxy requests through /api.',
    redactSnippet: true,
  },
  {
    id: 'secret-github',
    severity: 'critical',
    category: 'secrets',
    title: 'Potential GitHub token exposed in source',
    regex: /\b(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/,
    remediation: 'Revoke this token immediately and store tokens strictly on the server.',
    redactSnippet: true,
  },
  {
    id: 'secret-stripe',
    severity: 'critical',
    category: 'secrets',
    title: 'Potential Stripe live secret key exposed',
    regex: /\bsk_live_[A-Za-z0-9]{16,}\b/,
    remediation: 'Never embed Stripe secret keys in client files. Rotate the key and move calls server-side.',
    redactSnippet: true,
  },
  {
    id: 'secret-google',
    severity: 'critical',
    category: 'secrets',
    title: 'Potential Google API key hardcoded in source',
    regex: /\bAIza[0-9A-Za-z_-]{30,}\b/,
    remediation: 'Keep private Gemini keys on the server (GEMINI_API_KEY) and restrict public browser keys.',
    redactSnippet: true,
  },
  {
    id: 'secret-private-key',
    severity: 'critical',
    category: 'secrets',
    title: 'Embedded private key block detected',
    regex: /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/,
    remediation: 'Remove private keys from source code and rotate compromised credentials.',
    redactSnippet: true,
  },
  {
    id: 'secret-service-role',
    severity: 'critical',
    category: 'secrets',
    title: 'Supabase service_role key reference in frontend file',
    regex: /VITE_SUPABASE_SERVICE_ROLE|SUPABASE_SERVICE_ROLE_KEY/,
    fileFilter: /\.(html|js|mjs|ts|tsx|jsx)$/i,
    remediation: 'Never reference service_role keys in browser code; use the anon key with Row Level Security.',
  },
  {
    id: 'xss-eval',
    severity: 'high',
    category: 'xss',
    title: 'Dynamic code execution via eval() / new Function()',
    regex: /\b(eval\s*\(|new\s+Function\s*\()/,
    fileFilter: /\.(js|mjs|ts|tsx|jsx|html)$/i,
    remediation: 'Replace dynamic eval() calls with explicit safe parsers or structured lookup maps.',
  },
  {
    id: 'xss-innerhtml',
    severity: 'medium',
    category: 'xss',
    title: 'Direct innerHTML / document.write assignment',
    regex: /(\.innerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML)/,
    fileFilter: /\.(js|mjs|ts|tsx|jsx|html)$/i,
    remediation: 'Use textContent, createElement, or properly escaped framework rendering when displaying dynamic data.',
  },
  {
    id: 'xss-js-url',
    severity: 'high',
    category: 'xss',
    title: 'javascript: URL detected',
    regex: /(href|src)\s*=\s*["']\s*javascript:/i,
    fileFilter: /\.(html|js|jsx|ts|tsx)$/i,
    remediation: 'Use button elements with event handlers or safe https: URLs instead of javascript: links.',
  },
  {
    id: 'rls-disabled',
    severity: 'high',
    category: 'rls',
    title: 'Row Level Security explicitly disabled',
    regex: /disable\s+row\s+level\s+security/i,
    fileFilter: /\.sql$/i,
    remediation: 'Enable RLS on user-facing tables and write least-privilege auth.uid() policies.',
  },
  {
    id: 'rls-open-policy',
    severity: 'medium',
    category: 'rls',
    title: 'Overly permissive RLS policy (USING true)',
    regex: /using\s*\(\s*true\s*\)/i,
    fileFilter: /\.sql$/i,
    remediation: 'Restrict SELECT/WRITE policies to authenticated owners or workspace members.',
  },
  {
    id: 'api-http-insecure',
    severity: 'low',
    category: 'api',
    title: 'Plain HTTP external endpoint used',
    regex: /fetch\s*\(\s*["']http:\/\/(?!localhost|127\.0\.0\.1)/i,
    fileFilter: /\.(js|mjs|ts|tsx|jsx|html)$/i,
    remediation: 'Upgrade API requests to HTTPS to prevent interception and mixed-content blocks.',
  },
  {
    id: 'api-wildcard-cors',
    severity: 'medium',
    category: 'api',
    title: 'Wildcard CORS header detected',
    regex: /Access-Control-Allow-Origin['"]?\s*[:=,]\s*['"]\*['"]/i,
    remediation: 'Restrict CORS origins to explicit trusted domains for authenticated endpoints.',
  },
  {
    id: 'auth-local-password',
    severity: 'high',
    category: 'auth',
    title: 'Potential password stored in browser storage',
    regex: /localStorage\.setItem\s*\(\s*["'][^"']*pass(word)?/i,
    remediation: 'Never store passwords in localStorage; rely on Supabase Auth or secure HttpOnly sessions.',
  },
  {
    id: 'dep-unpinned-cdn',
    severity: 'low',
    category: 'dependencies',
    title: 'Unpinned @latest CDN script reference',
    regex: /<script[^>]+src=["']https?:\/\/[^"']+@latest/i,
    fileFilter: /\.html?$/i,
    remediation: 'Pin external CDN dependencies to explicit versions (and add integrity attributes when possible).',
  },
];

const SEVERITY_PENALTY: Record<SecuritySeverity, number> = {
  critical: 30,
  high: 15,
  medium: 6,
  low: 2,
};

export function scanProjectSecurity(files: ProjectFile[]): SecurityScanReport {
  const findings: SecurityFinding[] = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    for (const rule of RULES) {
      if (rule.fileFilter && !rule.fileFilter.test(file.path)) continue;
      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        if (!rule.regex.test(lineText)) continue;
        findings.push({
          id: `${rule.id}_${file.path}_${i + 1}`,
          severity: rule.severity,
          category: rule.category,
          title: rule.title,
          file: file.path,
          line: i + 1,
          snippet: rule.redactSnippet
            ? '[redacted potential secret]'
            : lineText.trim().slice(0, 110),
          remediation: rule.remediation,
        });
        // Avoid flooding with duplicate hits for the same rule on the same file
        if (findings.filter((f) => f.id.startsWith(`${rule.id}_${file.path}_`)).length >= 3) {
          break;
        }
      }
    }
  }

  const counts: Record<SecuritySeverity, number> = {
    critical: findings.filter((f) => f.severity === 'critical').length,
    high: findings.filter((f) => f.severity === 'high').length,
    medium: findings.filter((f) => f.severity === 'medium').length,
    low: findings.filter((f) => f.severity === 'low').length,
  };

  const penalty =
    counts.critical * SEVERITY_PENALTY.critical +
    counts.high * SEVERITY_PENALTY.high +
    counts.medium * SEVERITY_PENALTY.medium +
    counts.low * SEVERITY_PENALTY.low;

  return {
    ranAt: Date.now(),
    score: Math.max(0, Math.min(100, 100 - penalty)),
    findings,
    counts,
    scannedFiles: files.length,
  };
}
