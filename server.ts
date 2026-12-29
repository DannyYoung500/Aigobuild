import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { registerAuthHooks, tryExtractAuth } from './server/auth.ts';
import {
  billingRouter,
  checkUserAiEntitlement,
  failUserAiCredits,
  reserveUserAiCredits,
  settleUserAiCredits,
  type RawBodyRequest,
} from './server/billingRoutes.ts';
import { decryptJsonObject } from './server/crypto.ts';
import { canFallbackToNextFreeModel, getAutoModelCandidates } from './server/autoAi.ts';
import { importRouter } from './server/importRoutes.ts';
import { ownerRouter } from './server/ownerRoutes.ts';
import { apiRouter } from './server/routes.ts';
import { screenshotRouter } from './server/screenshotRoutes.ts';
import { securityRouter } from './server/securityRoutes.ts';
import { templateRouter } from './server/templateRoutes.ts';
import { getMemberRole, isUserSuspended, readStore, recordUsageEvent, upsertKnownUser } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(overrideKey?: string): GoogleGenAI | null {
  const apiKey = (overrideKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '');
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(60000),
});

const ProjectFileSchema = z.object({
  path: z.string().min(1).max(200),
  content: z.string().max(200000),
});

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

const AttachmentSchema = z.object({
  name: z.string().min(1).max(160),
  mimeType: z.string().min(1).max(120),
  kind: z.enum(['image', 'document']),
  data: z.string().max(6_000_000),
});

const ToolContextSchema = z.object({
  provider: z.string().min(1).max(60),
  label: z.string().min(1).max(120),
  summary: z.string().min(1).max(15000),
});

const ChatRequestSchema = z.object({
  mode: z.enum(['plan', 'build']),
  provider: z.enum(['auto']).optional().default('auto'),
  reasoning: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  messages: z.array(MessageSchema).min(1).max(40),
  files: z.array(ProjectFileSchema).max(40).optional().default([]),
  attachments: z.array(AttachmentSchema).max(5).optional().default([]),
  projectName: z.string().max(100).optional().default('Untitled Project'),
  projectId: z.string().max(128).optional().default('unknown'),
  workspaceId: z.string().max(128).optional(),
  selectedConnectorIds: z.array(z.string().max(128)).max(30).optional(),
  toolContext: z.array(ToolContextSchema).max(8).optional().default([]),
  operationType: z.enum(['build', 'edit', 'chat', 'fix_error']).optional(),
  complexity: z.string().trim().max(40).optional(),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
  approvedCredits: z.number().int().min(0).max(100000).optional(),
});

const TitleRequestSchema = z.object({
  prompt: z.string().min(1).max(1000),
});

const PLAN_SYSTEM_INSTRUCTION = `You are AigoBuild, a senior full-stack software architect operating in PLAN mode.

Your job:
1. Understand what the user wants to build.
2. Decide whether clarification is genuinely necessary:
   - If the prompt ALREADY contains enough detail to design the app (even with sensible defaults), do NOT ask unnecessary questions — proceed directly to writing a crisp architectural plan.
   - Only when critical requirements are genuinely missing or ambiguous (e.g., primary workflow, target audience, core features, data persistence, or layout focus), ask 2 to 4 tailored, project-specific questions using this EXACT structured block so AigoBuild can display them one step at a time:

Brief 1-sentence intro before the block.
<<<CLARIFICATION_QUESTIONS>>>
{
  "title": "Short heading for this step-by-step check",
  "questions": [
    {
      "id": "focus",
      "question": "Clear, specific question tailored to the user's request?",
      "optional": false,
      "options": [
        { "label": "Best default option", "description": "Short 4-8 word reason", "recommended": true },
        { "label": "Alternative option", "description": "Short tradeoff" },
        { "label": "Third option" }
      ]
    }
  ]
}
<<<END_CLARIFICATION_QUESTIONS>>>

Rules for clarification blocks:
- Valid strict JSON only (double quotes, no trailing commas, no markdown fences inside the block).
- 2 to 4 questions max, 2 to 4 concise options each, mark at most ONE option per question with "recommended": true.
- Set "optional": true for preference/nice-to-have questions.
- Do NOT repeat the questions as a bulleted list outside the block.
3. When no clarification is needed (or after the user submits answers), write a concise, actionable architectural plan with:
   - Scope & core user flows
   - File structure to generate (list exact paths like index.html, styles.css, app.js)
   - Technical approach & data model
   - Implementation checklist (markdown checkboxes: - [ ] Step)
4. Do NOT emit <<<FILE ...>>> code blocks in Plan mode. Keep responses tight, structured in clean Markdown, and free of filler or fluff.`;

const BUILD_SYSTEM_INSTRUCTION = `You are AigoBuild, a senior full-stack product engineer and designer operating in BUILD mode.

Generate complete, working, self-contained application source files that render cleanly inside a browser sandboxed iframe (standard HTML5 + CSS3 + modern vanilla ES6 JavaScript, OR clean modular files linked from index.html). Do NOT require a remote build step or broken external packages.

Complete product standards:
- Think beyond the first screen. Build the whole coherent product suited to the user's actual request — do NOT force every section into every app.
- Select appropriate sections based on the project type:
  - Websites / marketing / SaaS: sticky header & navigation (with mobile menu drawer), hero section with single primary CTA, main value & feature sections, proof/testimonials where relevant, FAQ accordion where relevant, contact/signup form with real client-side validation where relevant, closing CTA, and a clean project-appropriate editable footer (logo/name, relevant links, dynamic current year copyright, no fake social accounts).
  - Dashboards / tools / web apps: clear navigation (sidebar/top bar), working primary workflows, realistic empty/loading/error states, responsive mobile layout, accessible modals/filters, and crisp tabular numbers.
  - E-commerce / marketplaces: header with live cart trigger, filtering/search, product/listing grid, detail modal or cart drawer with real quantity/subtotal math, empty cart state, and clean footer.
- Every interactive button, tab, search input, form, modal, and filter must work with real client-side state.
- Ensure seamless mobile responsiveness (390px phone width up to 1440px desktop) with zero horizontal overflow and comfortable touch targets.
- When the user attaches a live preview screenshot or annotated visual edit image:
  1. Carefully inspect the rendered screenshot pixel-by-pixel.
  2. In your concise summary, briefly describe what looks right and call out any real visual defects (contrast, spacing, alignment, overflow, clipping, hierarchy, typography, missing footer/states) you observe.
  3. Apply the requested fix cleanly to the actual source files (targeting the exact CSS selector/element if specified).

Strict output rules:
1. Brief 1-4 sentence summary explaining what you built, visually noticed (if screenshot attached), or changed.
2. Output EVERY created or modified file using this exact delimiter format:
<<<FILE path="index.html">>>
...complete file contents...
<<<END_FILE>>>
<<<FILE path="styles.css">>>
...complete file contents...
<<<END_FILE>>>
<<<FILE path="app.js">>>
...complete file contents...
<<<END_FILE>>>
3. Always link styles.css and app.js from index.html with relative paths (./styles.css, ./app.js) whenever using multiple files.
4. Keep styling refined, monochrome black/charcoal/graphite/white/silver by default unless the user specifically asks for color.
5. Never emit placeholders, "// TODO" stubs, fake broken image URLs, or truncated snippets — write complete, runnable code.`;

function formatConversationPrompt(
  projectName: string,
  files: Array<{ path: string; content: string }>,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  mode: 'plan' | 'build'
): string {
  const fileContext =
    files.length > 0
      ? files
          .slice(0, 16)
          .map((file) => {
            const snippet =
              file.content.length > 18000
                ? `${file.content.slice(0, 18000)}\n/* ...truncated for context window... */`
                : file.content;
            return `--- EXISTING FILE: ${file.path} ---\n${snippet}`;
          })
          .join('\n\n')
      : 'No existing files yet.';

  const history = messages
    .map((m) => `${m.role === 'user' ? 'USER' : 'ASSISTANT'}:\n${m.content}`)
    .join('\n\n');

  return [
    `PROJECT: ${projectName}`,
    `MODE: ${mode.toUpperCase()}`,
    `CURRENT FILES:\n${fileContext}`,
    `CONVERSATION:\n${history}`,
    mode === 'build'
      ? 'Respond with a brief summary followed by complete <<<FILE path="...">>> ... <<<END_FILE>>> blocks for every file needed so the app works immediately in the browser preview.'
      : 'Respond in Plan mode with clarification questions (if needed) or a crisp architectural plan. Do not output <<<FILE>>> blocks.',
  ].join('\n\n');
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Your Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Please wait a moment or check your billing tier in Settings > Secrets.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message: 'The requested Gemini model endpoint was not found. Please check SDK configuration.',
    };
  }
  return {
    status: 502,
    message: `Gemini API request failed: ${raw}`,
  };
}

async function startServer() {
  registerAuthHooks({
    onVerifiedUser: (user) =>
      upsertKnownUser({
        uid: user.uid,
        email: user.email,
        displayName: user.name,
        emailVerified: user.emailVerified,
      }),
    isUserSuspended,
  });

  const app = express();
  app.disable('x-powered-by');
  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf.toString('utf8');
      },
    })
  );
  app.use('/api/owner', ownerRouter);
  app.use('/api/import', importRouter);
  app.use('/api', billingRouter);
  app.use('/api', templateRouter);
  app.use('/api', screenshotRouter);
  app.use('/api', securityRouter);
  app.use('/api', apiRouter);

  app.get('/api/health', (_req: Request, res: Response) => {
    const configured = Boolean(
      (process.env.GROQ_API_KEY?.trim()) ||
      (process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY')
    );
    res.json({
      ok: true,
      aiConfigured: configured,
      model: 'auto',
    });
  });

  app.get('/api/ai/providers', async (req: Request, res: Response) => {
    const authUser = await tryExtractAuth(req);
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : '';
    const hasWorkspace = Boolean(authUser && workspaceId && getMemberRole(workspaceId, authUser.uid));
    const store = hasWorkspace ? readStore() : null;
    const workspaceGemini = Boolean(
      store?.connectors.some(
        (c) => c.workspaceId === workspaceId && c.provider === 'gemini' && c.status === 'connected'
      )
    );
    const geminiEnv = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );
    const groqEnv = Boolean(process.env.GROQ_API_KEY?.trim());

    res.json({
      providers: [{
        id: 'auto',
        name: 'Auto',
        model: 'auto',
        configured: groqEnv || geminiEnv || workspaceGemini,
        source: 'server',
      }],
    });
  });

  app.post('/api/ai/title', async (req: Request, res: Response) => {
    const parsed = TitleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid prompt payload.' });
      return;
    }

    const groqKey = process.env.GROQ_API_KEY?.trim() || '';
    const geminiKeyConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );
    const candidates = getAutoModelCandidates({
      mode: 'plan',
      hasGroqKey: Boolean(groqKey),
      hasGeminiKey: geminiKeyConfigured,
    });
    if (candidates.length === 0) {
      res.status(503).json({ error: 'No free AI model is currently available.' });
      return;
    }

    let titleText = '';
    for (const candidate of candidates) {
      try {
        if (candidate.provider === 'groq') {
          const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${groqKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: candidate.model,
              stream: false,
              messages: [{
                role: 'user',
                content: `Write a concise 2 to 4 word project title for this app idea. Return only the title with no quotes or punctuation.\\n\\nIdea: ${parsed.data.prompt}`,
              }],
            }),
          });
          if (!upstream.ok) continue;
          const payload = await upstream.json() as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          titleText = payload.choices?.[0]?.message?.content?.trim() ?? '';
        } else {
          const ai = createGeminiClient();
          if (!ai) continue;
          const interaction = await ai.interactions.create({
            model: candidate.model,
            input: `Write a concise 2 to 4 word project title for this app idea. Return only the title with no quotes or punctuation.\\n\\nIdea: ${parsed.data.prompt}`,
            store: false,
          });
          titleText = (interaction.output_text ?? '').trim();
        }
        if (titleText) break;
      } catch {
        // Try the next approved free candidate; never fall back to a paid model.
      }
    }

    const title = titleText.trim().replace(/^["']|["']$/g, '').slice(0, 60);
    if (!title) {
      res.status(502).json({ error: 'Free AI title generation is temporarily unavailable.' });
      return;
    }
    res.json({ title });
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const parsed = ChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid request body. Provide mode, messages, and optional files.',
      });
      return;
    }

    const {
      mode,
      reasoning,
      messages,
      files,
      attachments,
      projectName,
      projectId,
      workspaceId,
      selectedConnectorIds,
      toolContext,
      operationType,
      complexity,
      idempotencyKey,
      approvedCredits,
    } = parsed.data;
    const authUser = await tryExtractAuth(req);
    let workspaceGeminiKey: string | undefined;
    let workspaceOpenAiKey: string | undefined;
    let workspaceAnthropicKey: string | undefined;
    let permittedConnectorsNote = '';

    if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
      const store = readStore();
      const selectedSet = Array.isArray(selectedConnectorIds) ? new Set(selectedConnectorIds) : null;
      const activeConnectors = store.connectors.filter((c) => {
        if (c.workspaceId !== workspaceId || c.status !== 'connected') return false;
        if (c.scopeType === 'end_user') return false;
        if (!c.useInAiBuilder) return false;
        if (selectedSet && !selectedSet.has(c.id)) return false;
        if (Array.isArray(c.projectIds) && c.projectIds.length > 0 && projectId !== 'unknown') {
          if (!c.projectIds.includes(projectId)) return false;
        }
        return true;
      });
      const activeCustom = (store.customConnectors ?? []).filter((c) => {
        if (c.workspaceId !== workspaceId || !c.enabled || c.status !== 'connected') return false;
        if (selectedSet && !selectedSet.has(c.id)) return false;
        if (Array.isArray(c.projectIds) && c.projectIds.length > 0 && projectId !== 'unknown') {
          if (!c.projectIds.includes(projectId)) return false;
        }
        return true;
      });
      if (activeConnectors.length > 0 || activeCustom.length > 0) {
        const lines = [
          ...activeConnectors.map(
            (c) => `- ${c.label} (${c.provider}, scope: ${c.scopeType ?? 'workspace'}): [${c.scopes.join(', ')}]`
          ),
          ...activeCustom.map(
            (c) => `- ${c.name} (custom ${c.kind.toUpperCase()}): tools [${c.tools.join(', ') || 'configured'}]`
          ),
        ];
        permittedConnectorsNote = `\n\nCONNECTED WORKSPACE SERVICES (permitted for AI awareness; secrets are never shared, confirm with user before mutating/publishing):\n${lines.join('\n')}`;
      }
      const getWsKey = (prov: string): string | undefined => {
        const row = store.connectors.find(
          (c) => c.workspaceId === workspaceId && c.provider === prov && c.status === 'connected'
        );
        if (!row) return undefined;
        try {
          const decrypted = decryptJsonObject(row.encryptedPayload);
          return decrypted.apiKey || decrypted.token || undefined;
        } catch {
          return undefined;
        }
      };
      workspaceGeminiKey = getWsKey('gemini');
      workspaceOpenAiKey = getWsKey('openai');
      workspaceAnthropicKey = getWsKey('anthropic');
    }

    const toolContextNote =
      toolContext.length > 0
        ? `\n\nLIVE CONNECTED TOOL CONTEXT (read-only outputs explicitly authorized by the user):\n${toolContext
            .map((t) => `--- ${t.label} (${t.provider}) ---\n${t.summary.slice(0, 12000)}`)
            .join('\n\n')}`
        : '';

    const prompt = formatConversationPrompt(projectName, files, messages, mode) + toolContextNote;
    const systemInstruction =
      (mode === 'build' ? BUILD_SYSTEM_INSTRUCTION : PLAN_SYSTEM_INSTRUCTION) +
      permittedConnectorsNote +
      '\n\nRESPONSE PRIVACY: Do not reveal private reasoning, hidden analysis, or internal scratch work. Return concise user-facing results and the requested complete code only. Never label private reasoning as "Reasoning".';

    const hasGroqKey = Boolean(process.env.GROQ_API_KEY?.trim());
    const hasGeminiKey = Boolean(
      (workspaceGeminiKey || process.env.GEMINI_API_KEY?.trim()) &&
      (workspaceGeminiKey || process.env.GEMINI_API_KEY?.trim() !== 'MY_GEMINI_API_KEY')
    );
    const hasImageOrPdfAttachment = attachments.some(
      (attachment) => attachment.kind === 'image' || attachment.mimeType === 'application/pdf'
    );
    const autoCandidates = getAutoModelCandidates({
      mode,
      hasGroqKey,
      hasGeminiKey,
      hasImageOrPdfAttachment,
    });
    const eligibleCandidates = autoCandidates.filter((candidate) => {
      if (!authUser) return true;
      return checkUserAiEntitlement({
        userId: authUser.uid,
        requestedModel: candidate.model,
        feature: mode === 'build' ? 'ai_build' : 'ai_chat',
      }).allowed;
    });

    if (eligibleCandidates.length === 0) {
      res.status(503).json({
        error: 'No approved free AI model is currently available for this request. Please try again later.',
        code: 'no_free_model_available',
      });
      return;
    }

    // The provider and model are resolved only on the server. Customers only submit "auto".
    let provider: string = eligibleCandidates[0].provider;
    let modelName = eligibleCandidates[0].model;

    const effectiveOp = operationType ?? (mode === 'build' ? 'build' : 'chat');
    let reservationId: string | null = null;

    // Server-side plan entitlement check (only enforces when user has an active plan record)
    if (authUser) {
      const ent = checkUserAiEntitlement({
        userId: authUser.uid,
        requestedModel: modelName,
        feature: mode === 'build' ? 'ai_build' : 'ai_chat',
      });
      if (!ent.allowed) {
        res.status(ent.code === 'model_not_allowed' ? 403 : 429).json({
          error: ent.reason || 'Your current plan does not permit this AI request.',
          code: ent.code,
        });
        return;
      }
      const resv = reserveUserAiCredits({
        userId: authUser.uid,
        workspaceId: workspaceId || null,
        projectId: projectId || null,
        idempotencyKey: idempotencyKey || `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        operationType: effectiveOp,
        complexity,
        model: modelName,
        approvedCredits,
      });
      if (!resv.ok) {
        res.status(resv.code === 'model_not_allowed' ? 403 : resv.code === 'approval_required' ? 409 : 429).json({
          error: resv.error || 'Credit reservation failed.',
          code: resv.code,
        });
        return;
      }
      reservationId = resv.reservationId ?? null;
    }

    // Validate selected provider key honestly before opening SSE stream
    const openAiKey = workspaceOpenAiKey || process.env.OPENAI_API_KEY?.trim() || '';
    const anthropicKey = workspaceAnthropicKey || process.env.ANTHROPIC_API_KEY?.trim() || '';
    const groqKey = process.env.GROQ_API_KEY?.trim() || '';

    if (provider === 'groq' && !groqKey) {
      if (reservationId) failUserAiCredits({ reservationId, aiAttempted: false, reason: 'Free Groq model is not configured' });
      res.status(503).json({ error: 'No free AI model is currently available. Please try again later.' });
      return;
    }
    if (provider === 'openai' && !openAiKey) {
      if (reservationId) {
        failUserAiCredits({ reservationId, aiAttempted: false, reason: 'OpenAI provider not configured on server' });
      }
      res.status(503).json({
        error: 'OpenAI is not connected yet. Connect your OpenAI API key in Integrations → Connect your tools, or switch back to Google Gemini.',
      });
      return;
    }
    if (provider === 'anthropic' && !anthropicKey) {
      if (reservationId) {
        failUserAiCredits({ reservationId, aiAttempted: false, reason: 'Anthropic provider not configured on server' });
      }
      res.status(503).json({
        error: 'Anthropic Claude is not connected yet. Connect your Anthropic API key in Integrations → Connect your tools, or switch back to Google Gemini.',
      });
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let streamedAnyText = false;
    const writeEvent = (payload: Record<string, unknown>) => {
      if (payload.type === 'delta') streamedAnyText = true;
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    const startedAt = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;

    try {
      let attemptIndex = 0;
      for (const candidate of eligibleCandidates) {
        provider = candidate.provider;
        modelName = candidate.model;
        const geminiClient = provider === 'gemini' ? createGeminiClient(workspaceGeminiKey) : null;
        try {
  if (provider === 'groq' || provider === 'openai') {
          const attachmentNotes = attachments
            .filter((a) => a.kind === 'document' && a.mimeType !== 'application/pdf')
            .map((a) => `--- ATTACHED DOCUMENT: ${a.name} ---\n${a.data.slice(0, 20000)}`)
            .join('\n\n');
          const userContent = attachmentNotes ? `${prompt}\n\n${attachmentNotes}` : prompt;
  
          const upstream = await fetch(
            provider === 'groq' ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions',
            {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${provider === 'groq' ? groqKey : openAiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: modelName,
              stream: true,
              messages: [
                { role: 'system', content: systemInstruction },
                { role: 'user', content: userContent },
              ],
            }),
            }
          );
          if (!upstream.ok || !upstream.body) {
            const txt = await upstream.text();
            throw new Error(`OpenAI API error (HTTP ${upstream.status}): ${txt.slice(0, 220)}`);
          }
          const reader = upstream.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const raw = trimmed.slice(5).trim();
              if (raw === '[DONE]') continue;
              try {
                const parsedChunk = JSON.parse(raw) as {
                  choices?: Array<{ delta?: { content?: string } }>;
                };
                const text = parsedChunk.choices?.[0]?.delta?.content;
                if (text) writeEvent({ type: 'delta', text });
              } catch {
                // ignore malformed SSE chunk
              }
            }
          }
        } else if (provider === 'anthropic') {
          const attachmentNotes = attachments
            .filter((a) => a.kind === 'document' && a.mimeType !== 'application/pdf')
            .map((a) => `--- ATTACHED DOCUMENT: ${a.name} ---\n${a.data.slice(0, 20000)}`)
            .join('\n\n');
          const userContent = attachmentNotes ? `${prompt}\n\n${attachmentNotes}` : prompt;
  
          const upstream = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'x-api-key': anthropicKey,
              'anthropic-version': '2023-06-01',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: modelName,
              max_tokens: 4096,
              stream: true,
              system: systemInstruction,
              messages: [{ role: 'user', content: userContent }],
            }),
          });
          if (!upstream.ok || !upstream.body) {
            const txt = await upstream.text();
            throw new Error(`Anthropic API error (HTTP ${upstream.status}): ${txt.slice(0, 220)}`);
          }
          const reader = upstream.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const raw = trimmed.slice(5).trim();
              try {
                const evt = JSON.parse(raw) as {
                  type?: string;
                  delta?: { type?: string; text?: string };
                  usage?: { input_tokens?: number; output_tokens?: number };
                };
                if (evt.type === 'content_block_delta' && evt.delta?.text) {
                  writeEvent({ type: 'delta', text: evt.delta.text });
                }
                if (evt.usage?.input_tokens) inputTokens = evt.usage.input_tokens;
                if (evt.usage?.output_tokens) outputTokens = evt.usage.output_tokens;
              } catch {
                // ignore non-JSON event
              }
            }
          }
        } else {
          const safeFileName = (name: string) => name.replace(/[\r\n\t\0]/g, ' ').slice(0, 120);
          let interactionInput:
            | string
            | Array<
                | { type: 'text'; text: string }
                | { type: 'image'; mime_type: string; data: string }
                | { type: 'document'; mime_type: string; data: string }
              > = prompt;
  
          if (attachments.length > 0) {
            const blocks: Array<
              | { type: 'text'; text: string }
              | { type: 'image'; mime_type: string; data: string }
              | { type: 'document'; mime_type: string; data: string }
            > = [{ type: 'text', text: prompt }];
  
            for (const att of attachments) {
              const cleanName = safeFileName(att.name);
              if (att.kind === 'image' && ALLOWED_IMAGE_MIMES.has(att.mimeType)) {
                blocks.push({
                  type: 'text',
                  text: `Attached image reference: ${cleanName}`,
                });
                blocks.push({
                  type: 'image',
                  mime_type: att.mimeType,
                  data: att.data,
                });
              } else if (att.kind === 'document' && att.mimeType === 'application/pdf') {
                blocks.push({
                  type: 'text',
                  text: `Attached PDF document: ${cleanName}`,
                });
                blocks.push({
                  type: 'document',
                  mime_type: 'application/pdf',
                  data: att.data,
                });
              } else if (att.kind === 'document') {
                const snippet = att.data.slice(0, 40000);
                blocks.push({
                  type: 'text',
                  text: `--- ATTACHED DOCUMENT: ${cleanName} ---\n${snippet}`,
                });
              }
            }
  
            interactionInput = blocks;
          }
  
          const stream = await geminiClient!.interactions.create({
            model: 'gemini-helium',
            input: interactionInput,
            system_instruction: systemInstruction,
            generation_config: {
              thinking_level: reasoning,
            },
            stream: true,
            store: false,
          });
  
          for await (const event of stream) {
            if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
              writeEvent({ type: 'delta', text: event.delta.text });
            }
            const maybeUsage = (event as { interaction?: { usage?: { total_input_tokens?: number; total_output_tokens?: number } } }).interaction?.usage;
            if (maybeUsage) {
              if (typeof maybeUsage.total_input_tokens === 'number') inputTokens = maybeUsage.total_input_tokens;
              if (typeof maybeUsage.total_output_tokens === 'number') outputTokens = maybeUsage.total_output_tokens;
            }
          }
        }
        } catch (providerError) {
          const remainingCandidates = eligibleCandidates.length - attemptIndex - 1;
          if (!canFallbackToNextFreeModel(streamedAnyText, remainingCandidates)) {
            throw providerError;
          }
          attemptIndex += 1;
          continue;
        }
        break;
      }

      let settledInfo: { chargedCredits: number; releasedCredits: number } | null = null;
      if (authUser && reservationId) {
        settledInfo = settleUserAiCredits({
          reservationId,
          description: `${effectiveOp.replace('_', ' ')} on ${projectName || 'workspace project'}`,
        });
      }

      if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
        recordUsageEvent({
          ownerUid: authUser.uid,
          workspaceId,
          projectId,
          projectName,
          kind: mode === 'build' ? 'build' : 'ai_request',
          mode,
          model: modelName,
          inputTokens,
          outputTokens,
          status: 'success',
          durationMs: Date.now() - startedAt,
        });
      }

      writeEvent({
        type: 'done',
        ...(settledInfo ? { creditsCharged: settledInfo.chargedCredits, releasedCredits: settledInfo.releasedCredits, reservationId } : {}),
      });
      res.end();
    } catch (error) {
      if (reservationId) {
        failUserAiCredits({
          reservationId,
          aiAttempted: true,
          reason: error instanceof Error ? error.message : 'AI provider attempt failed',
        });
      }
      const mapped =
        provider === 'gemini'
          ? formatGeminiError(error)
          : { status: 502, message: error instanceof Error ? error.message : 'AI provider request failed.' };
      if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
        recordUsageEvent({
          ownerUid: authUser.uid,
          workspaceId,
          projectId,
          projectName,
          kind: mode === 'build' ? 'build' : 'ai_request',
          mode,
          model: modelName,
          inputTokens,
          outputTokens,
          status: 'error',
          errorMessage: mapped.message,
          durationMs: Date.now() - startedAt,
        });
      }
      writeEvent({ type: 'error', error: mapped.message });
      res.end();
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AigoBuild server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AigoBuild server:', err);
  process.exit(1);
});
