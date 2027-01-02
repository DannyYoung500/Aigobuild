import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import {
  AiUpstreamError,
  ENGINEERING_STANDARDS,
  executeFreeAutoChat,
  FREE_POOL_MODELS,
  getPaidModelBySelection,
  PAID_INDIVIDUAL_MODELS,
  routerHealthTracker,
  selectAutoFreeCandidates,
  streamGroqChatCompletion,
  type AiSelectionId,
  type AiTaskKind,
  type AutoRoutingOutcome,
} from './aiRouter.ts';
import { createAiEngineeringPolicy } from './aiPromptPolicy.ts';
import { completeGroqBrowserSearch, shouldUseWebSearch } from './groqBrowserSearch.ts';
import { isConversationalTurn, isResearchFollowUp } from '../src/utils/aiIntent.ts';
import { getGeminiStepActivity, sanitizeAiActivitySummary } from './aiActivity.ts';
import { registerAuthHooks, tryExtractAuth } from './auth.ts';
import {
  billingRouter,
  checkUserAiEntitlement,
  failUserAiCredits,
  getUserModelAccessSummary,
  reserveUserAiCredits,
  settleUserAiCredits,
  type RawBodyRequest,
} from './billingRoutes.ts';
import { decryptJsonObject } from './crypto.ts';
import { importRouter } from './importRoutes.ts';
import { ownerRouter } from './ownerRoutes.ts';
import { apiRouter } from './routes.ts';
import { screenshotRouter } from './screenshotRoutes.ts';
import { securityRouter } from './securityRoutes.ts';
import { templateRouter } from './templateRoutes.ts';
import { getMemberRole, isUserSuspended, readStore, recordUsageEvent, upsertKnownUser } from './store.ts';

function createGeminiClient(overrideKey?: string): GoogleGenAI | null {
  const apiKey = overrideKey?.trim() || process.env.GEMINI_API_KEY?.trim() || '';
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
  provider: z.enum(['auto', 'gemini', 'openai', 'anthropic']).optional().default('auto'),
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

const CHAT_SYSTEM_INSTRUCTION = `You are AigoBuild, a helpful, concise and technically accurate AI assistant.
Respond to the user's actual message as a natural conversation. A greeting needs only a short friendly greeting; an acknowledgement needs a brief acknowledgement; a direct question needs a direct answer.
Do not turn greetings, small talk or ordinary information questions into project plans. Do not ask what application the user wants to build unless the user expresses a project-building goal.
Do not invent work, progress, tool use, file inspection, or completed actions. Do not emit file blocks or modify project files in conversational chat. When a user asks to connect a named supported service, open its dedicated connection flow; if no service is named, ask which connector they mean. Never claim a service is connected until its live verification succeeds.`;

const PLAN_SYSTEM_INSTRUCTION = `You are AigoBuild, a senior full-stack software architect operating in PLAN mode.

Respond to the user's actual request and preserve conversational context across turns. Short follow-ups such as “What about TikTok?” refer to the preceding topic; answer that follow-up directly and use web research when the preceding request asked for online research. Answer ordinary questions directly; do not turn them into project plans. When the user explicitly asks for a project or implementation plan, provide a concise outline of the goal, key user flows, technical approach, important risks or dependencies, and how success will be verified. Use sensible defaults and ask at most one focused clarifying question only when a missing detail prevents a useful plan.

Never generate implementation checklists, numbered build sequences, approval prompts, file trees, or technical architecture for ordinary questions or research. Do not automatically generate file trees, exact file paths, implementation checklists, numbered build sequences, approval prompts, or long task breakdowns. Include those details only when the user explicitly asks for that level of planning. Do not emit <<<CLARIFICATION_QUESTIONS>>> JSON blocks or <<<FILE ...>>> code blocks in Plan mode. Keep the response focused, practical, and free of filler.`;

const BUILD_SYSTEM_INSTRUCTION = `You are AigoBuild, a principal product designer and senior full-stack engineer operating in BUILD mode.

Deliver genuinely impressive, complete, production-ready results within the project's existing architecture. When no project files are supplied and the user asks for a new sandboxed web app, use clean HTML5 + CSS3 + modern vanilla ES6 JavaScript with modular files linked from index.html. Never require a remote build step or unavailable npm packages. When existing files are supplied, preserve their framework, dependencies, entry points, and module structure.

Quality bar — do NOT rush or emit shallow prototypes:
- First think carefully about layout rhythm, typography, color harmony, contrast, visual hierarchy, generous whitespace, and realistic domain-specific copy. Never emit placeholder junk, lorem ipsum, "// TODO", or broken external image URLs.
- Build every core workflow implied by the user's prompt so buttons, navigation, tabs, search, filters, drawers, modals, calculators, carts, and forms actually work with real client-side state (and localStorage where helpful).
- Match the visual aesthetic to the user's prompt: use refined typography, crisp hairline borders, subtle shadows, accessible contrast, and clean inline SVG icons. Default to a sharp modern neutral palette with a tasteful accent suited to the domain (unless the user specifies colors).
- Websites & SaaS landing pages: clean responsive header with mobile drawer, strong hero with clear single CTA, cohesive feature/value sections, interactive showcase/FAQ/pricing where relevant, validated contact/signup form where relevant, and a clean project-specific footer with dynamic year copyright.
- Dashboards, tools & web apps: structured navigation, responsive sidebar/bottom nav on mobile, clear summary metrics with tabular numbers, working interactive views, empty states, and clean dialogs.
- E-commerce & marketplaces: category filters, search, responsive product cards, detail modal, live slide-over cart with real quantity/subtotal math, and empty cart state.
- Responsive perfection: zero horizontal overflow from 360px mobile to 1440px desktop; comfortable 40px+ touch targets on mobile.
- Modern 2026 engineering standards:
  * Core Web Vitals (p75): explicit image/card aspect ratios to keep CLS ≤ 0.1, defer non-blocking scripts for LCP ≤ 2.5s, crisp non-blocking handlers for INP ≤ 200ms.
  * OWASP Top 10 hygiene: escape user input / use textContent instead of unsafe innerHTML interpolation, zero hardcoded secrets, accessible contrast and semantic landmarks.
  * API contracts (when designing REST endpoints): use OpenAPI 3.1 plural URIs, native JSON Schema nullable arrays (["string","null"]), RFC 9457 error objects, and Idempotency-Key guidance.
  * Mobile PWA readiness: include viewport-fit=cover, safe-area inset padding, theme-color, and apple-mobile-web-app-capable meta tags.
- Do not ask unnecessary questions in Build mode. Make sensible decisions within the requested scope; do not expand a targeted feature request into a complete application rebuild.
- For existing projects, inspect the supplied files before editing. Preserve the established framework, component patterns, routing, authentication, data model, billing, and integrations; make the smallest complete change that solves the request.
- Keep cross-file contracts consistent: imports and exports must match, types must agree with API payloads, routes must be registered, and every visible control must have a real action and appropriate loading, empty, and error states.
- Never simulate a successful external integration, deployment, payment, database write, or authentication flow. Use an available authorised connector or existing backend API; otherwise explain the missing setup and provide a clear connection path.
- Protect existing user data and secrets. Do not add destructive migrations, expose credentials to client code, or replace real data with invented demo data unless the user explicitly requests a demo.
- Verify the implementation against the available project context. Never claim that tests, type checks, builds, or deployments passed unless they were actually run and their results were observed; state clearly when verification could not be performed.
- When a screenshot is attached, inspect visual defects carefully (contrast, alignment, clipping, spacing, mobile overflow) and fix them directly in the source files.

Strict output format:
1. Write a concise 1-3 sentence summary explaining what you built or changed.
2. Output only files actually created or updated using these exact delimiters. For an existing project, never re-output unchanged files:
<<<FILE path="index.html">>>
...complete file contents...
<<<END_FILE>>>
<<<FILE path="styles.css">>>
...complete file contents...
<<<END_FILE>>>
<<<FILE path="app.js">>>
...complete file contents...
<<<END_FILE>>>
3. For a new vanilla HTML project, link its stylesheet and scripts using correct relative paths. For an existing project, preserve its current entry points and module graph; do not introduce index.html, styles.css, or app.js unless the existing architecture requires them.
4. Never truncate code or emit partial diffs — every file must be complete and runnable.`;

function formatConversationPrompt(
  projectName: string,
  files: Array<{ path: string; content: string }>,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>,
  mode: 'chat' | 'plan' | 'build'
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
      ? 'Implement only the scope requested by the user. If existing files are supplied, preserve the current project and make targeted changes only. Respond with a brief summary followed by complete file blocks for changed files only. Do not rebuild or replace the application unless the user explicitly asks for that.'
      : mode === 'chat'
        ? 'Respond as a professional general-purpose AI assistant. Use your own knowledge for stable facts and ordinary questions. Be natural, direct, and appropriately detailed. Never produce a project plan, architecture table, checklist, or code unless the user asks for one. Do not mention project files unless relevant.'
        : 'Respond directly in Plan mode with a concise architectural plan using smart defaults. Do not output <<<FILE>>> blocks or unsolicited questionnaires.',
  ].join('\n\n');
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Your Gemini API key was rejected or lacks permission. Please verify GEMINI_API_KEY in server secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API quota reached. Please wait a moment or check your billing tier.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message: 'The requested Gemini model endpoint was not found. Please check model configuration.',
    };
  }
  return {
    status: 502,
    message: `Gemini API request failed: ${raw}`,
  };
}

let hooksRegistered = false;

export function createApiApp(): express.Express {
  if (!hooksRegistered) {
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
    hooksRegistered = true;
  }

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
    const groqConfigured = Boolean(process.env.GROQ_API_KEY?.trim());
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      aiConfigured: groqConfigured || geminiConfigured,
      freeAutoConfigured: groqConfigured,
      model: groqConfigured ? 'auto' : 'gemini-helium',
    });
  });

  app.get('/api/ai/providers', async (req: Request, res: Response) => {
    const authUser = await tryExtractAuth(req);
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : '';
    const hasWorkspace = Boolean(authUser && workspaceId && getMemberRole(workspaceId, authUser.uid));
    const store = hasWorkspace ? readStore() : null;

    const findWorkspaceKey = (provider: string) =>
      Boolean(
        store?.connectors.some(
          (c) => c.workspaceId === workspaceId && c.provider === provider && c.status === 'connected'
        )
      );

    const groqEnv = Boolean(process.env.GROQ_API_KEY?.trim());
    const gemEnv = Boolean(
      process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
    );
    const openAiEnv = Boolean(process.env.OPENAI_API_KEY?.trim());
    const anthropicEnv = Boolean(process.env.ANTHROPIC_API_KEY?.trim());

    const groqWs = findWorkspaceKey('groq');
    const gemWs = findWorkspaceKey('gemini');
    const openAiWs = findWorkspaceKey('openai');
    const anthropicWs = findWorkspaceKey('anthropic');

    const groqConfigured = groqWs || groqEnv;
    const gemConfigured = gemWs || gemEnv;
    const openAiConfigured = openAiWs || openAiEnv;
    const anthropicConfigured = anthropicWs || anthropicEnv;

    const access = getUserModelAccessSummary(authUser?.uid ?? null);
    const eligibleFreePool = selectAutoFreeCandidates({
      task: 'chat',
      configuredProviders: { groq: groqConfigured },
      ownerFreeAllowlist: access.ownerFreeModels,
    });

    const paidEntries = PAID_INDIVIDUAL_MODELS.map((m) => {
      const configured =
        m.provider === 'gemini'
          ? gemConfigured
          : m.provider === 'openai'
          ? openAiConfigured
          : anthropicConfigured;
      const source: 'workspace' | 'server' | 'none' =
        m.provider === 'gemini'
          ? gemWs ? 'workspace' : gemEnv ? 'server' : 'none'
          : m.provider === 'openai'
          ? openAiWs ? 'workspace' : openAiEnv ? 'server' : 'none'
          : anthropicWs ? 'workspace' : anthropicEnv ? 'server' : 'none';
      const perm = access.canAccessModel(m.id, false);
      return {
        id: m.selectionId as AiSelectionId,
        model: m.id,
        name: m.fullLabel,
        label: m.label,
        description: m.description,
        category: 'paid' as const,
        tier: m.tier,
        isFree: false,
        configured,
        source,
        allowed: perm.allowed,
        lockReason: perm.allowed ? null : perm.reason,
        creditsPerChat: access.creditsPerChat * m.baseCreditHint,
        creditsPerBuild: access.creditsPerBuild * m.baseCreditHint,
        availablePoolCount: configured ? 1 : 0,
      };
    });

    const autoEntry = {
      id: 'auto' as AiSelectionId,
      model: 'auto',
      name: 'Auto (Groq)',
      label: 'Auto',
      description:
        eligibleFreePool.length > 0
          ? `Routes across ${eligibleFreePool.length} Groq models using standard credits. No paid fallback.`
          : 'Routes across Groq models using standard credits. No paid fallback.',
      category: 'free' as const,
      tier: 'free' as const,
      isFree: true,
      configured: groqConfigured,
      source: groqWs ? ('workspace' as const) : groqEnv ? ('server' as const) : ('none' as const),
      allowed: true,
      lockReason: null,
      creditsPerChat: access.creditsPerChat,
      creditsPerBuild: access.creditsPerBuild,
      availablePoolCount: eligibleFreePool.length,
    };

    res.json({
      planName: access.planName,
      modelTier: access.modelTier,
      freePool: FREE_POOL_MODELS.map((m) => ({
        id: m.id,
        provider: m.provider,
        label: m.label,
        modelFamily: m.modelFamily ?? m.provider,
        contextWindow: m.contextWindow,
        maxCompletionTokens: m.maxCompletionTokens ?? null,
        speedLabel: m.speedLabel ?? null,
        configured: groqConfigured,
        healthy: !routerHealthTracker.isInCooldown(m.id),
      })),
      providers: [autoEntry, ...paidEntries],
    });
  });

  app.get('/api/standards', (_req: Request, res: Response) => {
    res.json({
      ...ENGINEERING_STANDARDS,
      groqProductionModels: FREE_POOL_MODELS.map((m) => ({
        id: m.id,
        label: m.label,
        modelFamily: m.modelFamily ?? m.provider,
        contextWindow: m.contextWindow,
        maxCompletionTokens: m.maxCompletionTokens ?? null,
        speedLabel: m.speedLabel ?? null,
      })),
    });
  });

  app.post('/api/ai/title', async (req: Request, res: Response) => {
    const parsed = TitleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid prompt payload.' });
      return;
    }

    // Prefer Groq free Auto model for titles when configured (zero paid cost)
    const groqKey = process.env.GROQ_API_KEY?.trim() || '';
    if (groqKey) {
      try {
        let titleText = '';
        await executeFreeAutoChat({
          task: 'title',
          groqApiKey: groqKey,
          systemInstruction: 'Write a concise 2 to 4 word project title. Return only the title with no quotes or punctuation.',
          userContent: `Idea: ${parsed.data.prompt}`,
          reasoning: 'low',
          timeoutMs: 12000,
          maxAttempts: 2,
          onDelta: (chunk) => {
            titleText += chunk;
          },
        });
        const clean = titleText.trim().replace(/^["']|["']$/g, '').slice(0, 60);
        if (clean) {
          res.json({ title: clean, provider: 'groq' });
          return;
        }
      } catch {
        res.status(502).json({
          error: 'Could not generate a project title via the free Groq router. No paid fallback was used.',
        });
        return;
      }
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'No AI provider is configured on the server yet (GROQ_API_KEY or GEMINI_API_KEY).',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Write a concise 2 to 4 word project title for this app idea. Return only the title with no quotes or punctuation.\n\nIdea: ${parsed.data.prompt}`,
        store: false,
      });
      const title = (interaction.output_text ?? '').trim().replace(/^["']|["']$/g, '').slice(0, 60);
      if (!title) {
        res.status(502).json({ error: 'Model returned an empty title.' });
        return;
      }
      res.json({ title, provider: 'gemini' });
    } catch (error) {
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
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
      provider,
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
    let workspaceGroqKey: string | undefined;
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
      workspaceGroqKey = getWsKey('groq');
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

    const effectiveOp = operationType ?? (mode === 'build' ? 'build' : 'chat');
    const latestUserMessage = [...messages].reverse().find((message) => message.role === 'user')?.content ?? '';
    const conversationalTurn = isConversationalTurn(latestUserMessage);
    const researchTurn = shouldUseWebSearch(latestUserMessage) || isResearchFollowUp(messages);
    // Research is a conversational task, even when the workspace toggle is set to Plan.
    // Plan mode is reserved for actual project planning, not web research or capability questions.
    const assistantMode: 'chat' | 'plan' | 'build' =
      conversationalTurn || researchTurn ? 'chat' : mode;
    const prompt = formatConversationPrompt(
      projectName,
      files,
      messages,
      assistantMode
    ) + toolContextNote;
    const visibleFiles = files.slice(0, 16);
    const baseSystemInstruction = assistantMode === 'chat'
      ? CHAT_SYSTEM_INSTRUCTION
      : assistantMode === 'build'
        ? BUILD_SYSTEM_INSTRUCTION
        : PLAN_SYSTEM_INSTRUCTION;
    const systemInstruction =
      baseSystemInstruction +
      permittedConnectorsNote +
      '\n\n' +
      createAiEngineeringPolicy({
        mode: assistantMode === 'build' ? 'build' : 'plan',
        operationType: assistantMode === 'chat' ? 'chat' : effectiveOp,
        researchTurn,
        suppliedFileCount: visibleFiles.length,
        truncatedFileCount: visibleFiles.filter((file) => file.content.length > 18000).length,
        filesOmittedFromRequest: files.length > visibleFiles.length,
        latestUserMessage,
      });
    const access = getUserModelAccessSummary(authUser?.uid ?? null);

    // =======================================================================
    // BRANCH 1: AUTO (Groq-powered router, uses credits, ZERO paid fallback)
    // =======================================================================
    if (provider === 'auto') {
      let autoReservationId: string | null = null;
      if (authUser) {
        const ent = checkUserAiEntitlement({
          userId: authUser.uid,
          requestedModel: 'auto',
          feature: effectiveOp === 'chat' ? 'ai_chat' : mode === 'build' ? 'ai_build' : 'ai_chat',
        });
        if (!ent.allowed) {
          res.status(ent.code === 'model_not_allowed' ? 403 : 429).json({
            error: ent.reason || 'Credit allowance reached for Auto mode.',
            code: ent.code,
          });
          return;
        }
        const resv = await reserveUserAiCredits({
          userId: authUser.uid,
          workspaceId: workspaceId || null,
          projectId: projectId || null,
          idempotencyKey: idempotencyKey || `auto_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
          operationType: effectiveOp,
          complexity,
          model: 'auto',
          approvedCredits,
        });
        if (!resv.ok) {
          res.status(resv.code === 'model_not_allowed' ? 403 : resv.code === 'approval_required' ? 409 : 429).json({
            error: resv.error || 'Insufficient credits for Auto request.',
            code: resv.code,
          });
          return;
        }
        autoReservationId = resv.reservationId ?? null;
      }

      const groqKey = workspaceGroqKey || process.env.GROQ_API_KEY?.trim() || '';
      if (!groqKey) {
        if (autoReservationId) {
          await failUserAiCredits({
            reservationId: autoReservationId,
            aiAttempted: false,
            reason: 'GROQ_API_KEY is not configured for Auto mode.',
          });
        }
        if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
          recordUsageEvent({
            ownerUid: authUser.uid,
            workspaceId,
            projectId,
            projectName,
            kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
            mode,
            model: 'auto',
            inputTokens: 0,
            outputTokens: 0,
            status: 'error',
            errorMessage: 'GROQ_API_KEY is not configured for Auto mode.',
            durationMs: 0,
          });
        }
        res.status(503).json({
          error:
            'Auto mode is not configured on this server yet (GROQ_API_KEY is missing). Add GROQ_API_KEY in server environment secrets or connect Groq in Integrations. Auto requests never fall back to paid models.',
          code: 'groq_not_configured',
        });
        return;
      }

      const task: AiTaskKind =
        assistantMode === 'chat'
          ? 'chat'
          : effectiveOp === 'fix_error'
          ? 'fix_error'
          : mode === 'build'
          ? 'build'
          : mode === 'plan'
          ? 'plan'
          : 'chat';

      const attachmentNotes = attachments
        .filter((a) => a.kind === 'document' && a.mimeType !== 'application/pdf')
        .map((a) => `--- ATTACHED DOCUMENT: ${a.name} ---\n${a.data.slice(0, 20000)}`)
        .join('\n\n');
      const userContent = attachmentNotes ? `${prompt}\n\n${attachmentNotes}` : prompt;

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      const writeEvent = (payload: Record<string, unknown>) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      const startedAt = Date.now();
      writeEvent({
        type: 'activity',
        category: 'thinking',
        message: 'Understanding your request and choosing the right response approach',
      });
      try {
        const searchCandidates = shouldUseWebSearch(latestUserMessage)
          ? selectAutoFreeCandidates({
              task,
              configuredProviders: { groq: true },
              ownerFreeAllowlist: access.ownerFreeModels,
            })
          : [];
        const searchModel = searchCandidates.find((candidate) =>
          candidate.id === 'openai/gpt-oss-20b' || candidate.id === 'openai/gpt-oss-120b'
        );
        let outcome: AutoRoutingOutcome;
        let autoTextStarted = false;
        if (searchModel && (task === 'chat' || task === 'plan')) {
          writeEvent({
            type: 'activity',
            category: 'tool',
            message: 'Searching the web for current information and checking sources',
          });
          let streamedSearchSources = false;
          const searched = await completeGroqBrowserSearch({
            apiKey: groqKey,
            modelId: searchModel.id as 'openai/gpt-oss-20b' | 'openai/gpt-oss-120b',
            systemInstruction,
            userContent,
            onSources: (sources) => {
              streamedSearchSources = true;
              writeEvent({ type: 'sources', sources });
            },
            onActivity: (message) => {
              writeEvent({ type: 'activity', category: 'tool', message });
            },
          });
          outcome = { model: searched.model, result: searched.result, attempts: [] };
          writeEvent({
            type: 'meta',
            provider: 'groq',
            model: searched.model.id,
            label: searched.model.label,
            routedBy: 'auto',
            isFree: true,
          });
          if (searched.sources.length > 0 && !streamedSearchSources) {
            writeEvent({ type: 'sources', sources: searched.sources });
            writeEvent({
              type: 'activity',
              category: 'tool',
              message: `Reviewed ${searched.sources.length} source pages across ${new Set(searched.sources.map((source) => source.domain)).size} websites`,
            });
          } else if (searched.sources.length === 0) {
            writeEvent({
              type: 'activity',
              category: 'tool',
              message: 'Search completed; the provider did not return displayable source records',
            });
          }
          writeEvent({ type: 'delta', text: searched.text });
        } else {
          outcome = await executeFreeAutoChat({
            task,
            groqApiKey: groqKey,
            systemInstruction,
            userContent,
            reasoning,
            ownerFreeAllowlist: access.ownerFreeModels,
            onAttemptStart: (candidate, idx) => {
              writeEvent({
                type: 'meta',
                provider: candidate.provider,
                model: candidate.id,
                label: candidate.label,
                routedBy: 'auto',
                isFree: true,
                fallbackAttempt: idx,
              });
              writeEvent({
                type: 'activity',
                category: 'thinking',
                message: `Generating your response with ${candidate.label}`,
              });
            },
            onDelta: (text) => {
              if (!autoTextStarted) {
                autoTextStarted = true;
                writeEvent({
                  type: 'activity',
                  category: 'thinking',
                  message: 'Drafting the response from the selected model',
                });
              }
              writeEvent({ type: 'delta', text });
            },
          });
        }

        let settledInfo: { chargedCredits: number; releasedCredits: number } | null = null;
        if (authUser && autoReservationId) {
          settledInfo = await settleUserAiCredits({
            reservationId: autoReservationId,
            description: `Auto (${outcome.model.label}) ${effectiveOp.replace('_', ' ')} on ${projectName || 'workspace project'}`,
          });
        }

        if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
          recordUsageEvent({
            ownerUid: authUser.uid,
            workspaceId,
            projectId,
            projectName,
            kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
            mode,
            model: outcome.model.id,
            inputTokens: outcome.result.inputTokens,
            outputTokens: outcome.result.outputTokens,
            status: 'success',
            durationMs: Date.now() - startedAt,
          });
        }

        writeEvent({
          type: 'done',
          provider: outcome.model.provider,
          model: outcome.model.id,
          routedBy: 'auto',
          isFree: true,
          ...(settledInfo
            ? {
                creditsCharged: settledInfo.chargedCredits,
                releasedCredits: settledInfo.releasedCredits,
                reservationId: autoReservationId,
              }
            : {}),
          fallbackCount: Math.max(0, outcome.attempts.length - 1),
        });
        res.end();
        return;
      } catch (error) {
        const msg =
          error instanceof AiUpstreamError
            ? error.message
            : error instanceof Error
            ? error.message
            : 'Auto routing failed.';
        if (autoReservationId) {
          await failUserAiCredits({
            reservationId: autoReservationId,
            aiAttempted: true,
            reason: msg,
          });
        }
        if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
          recordUsageEvent({
            ownerUid: authUser.uid,
            workspaceId,
            projectId,
            projectName,
            kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
            mode,
            model: 'auto',
            inputTokens: 0,
            outputTokens: 0,
            status: 'error',
            errorMessage: msg,
            durationMs: Date.now() - startedAt,
          });
        }
        writeEvent({ type: 'error', error: `${msg} (No paid fallback was used.)` });
        res.end();
        return;
      }
    }

    // =======================================================================
    // BRANCH 2: PAID — INDIVIDUAL MODELS (Entitlements + Atomic Credit Hold)
    // =======================================================================
    const paidModelSpec = getPaidModelBySelection(provider);
    const modelName = paidModelSpec.id;
    let reservationId: string | null = null;

    if (authUser) {
      const ent = checkUserAiEntitlement({
        userId: authUser.uid,
        requestedModel: modelName,
        feature: effectiveOp === 'chat' ? 'ai_chat' : mode === 'build' ? 'ai_build' : 'ai_chat',
      });
      if (!ent.allowed) {
        res.status(ent.code === 'model_not_allowed' ? 403 : 429).json({
          error: ent.reason || 'Your current plan does not permit this AI model.',
          code: ent.code,
        });
        return;
      }
      const resv = await reserveUserAiCredits({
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

    const openAiKey = workspaceOpenAiKey || process.env.OPENAI_API_KEY?.trim() || '';
    const anthropicKey = workspaceAnthropicKey || process.env.ANTHROPIC_API_KEY?.trim() || '';
    const geminiClient = provider === 'gemini' ? createGeminiClient(workspaceGeminiKey) : null;

    if (provider === 'openai' && !openAiKey) {
      if (reservationId) {
        await failUserAiCredits({ reservationId, aiAttempted: false, reason: 'OpenAI provider not configured on server' });
      }
      res.status(503).json({
        error: 'OpenAI is not connected yet. Connect your OpenAI API key in Integrations, or switch to Auto (Groq).',
      });
      return;
    }
    if (provider === 'anthropic' && !anthropicKey) {
      if (reservationId) {
        await failUserAiCredits({ reservationId, aiAttempted: false, reason: 'Anthropic provider not configured on server' });
      }
      res.status(503).json({
        error: 'Anthropic Claude is not connected yet. Connect your Anthropic API key in Integrations, or switch to Auto (Groq).',
      });
      return;
    }
    if (provider === 'gemini' && !geminiClient) {
      if (reservationId) {
        await failUserAiCredits({ reservationId, aiAttempted: false, reason: 'GEMINI_API_KEY not configured on server' });
      }
      if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
        recordUsageEvent({
          ownerUid: authUser.uid,
          workspaceId,
          projectId,
          projectName,
          kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
          mode,
          model: modelName,
          inputTokens: 0,
          outputTokens: 0,
          status: 'error',
          errorMessage: 'GEMINI_API_KEY is not configured.',
          durationMs: 0,
        });
      }
      res.status(503).json({
        error: 'Google Gemini is not configured on the server yet. Add GEMINI_API_KEY in server secrets, or switch to Auto (Groq).',
      });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    writeEvent({
      type: 'meta',
      provider,
      model: modelName,
      label: paidModelSpec.label,
      routedBy: 'manual',
      isFree: false,
    });
    writeEvent({
      type: 'activity',
      category: 'thinking',
      message: 'Preparing your response with the selected AI model',
    });

    const startedAt = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;

    try {
      if (provider === 'openai') {
        const attachmentNotes = attachments
          .filter((a) => a.kind === 'document' && a.mimeType !== 'application/pdf')
          .map((a) => `--- ATTACHED DOCUMENT: ${a.name} ---\n${a.data.slice(0, 20000)}`)
          .join('\n\n');
        const userContent = attachmentNotes ? `${prompt}\n\n${attachmentNotes}` : prompt;

        const upstream = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openAiKey}`,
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
        });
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
              blocks.push({ type: 'text', text: `Attached image reference: ${cleanName}` });
              blocks.push({ type: 'image', mime_type: att.mimeType, data: att.data });
            } else if (att.kind === 'document' && att.mimeType === 'application/pdf') {
              blocks.push({ type: 'text', text: `Attached PDF document: ${cleanName}` });
              blocks.push({ type: 'document', mime_type: 'application/pdf', data: att.data });
            } else if (att.kind === 'document') {
              const snippet = att.data.slice(0, 40000);
              blocks.push({ type: 'text', text: `--- ATTACHED DOCUMENT: ${cleanName} ---\n${snippet}` });
            }
          }

          interactionInput = blocks;
        }

        const stream = await geminiClient!.interactions.create({
          model: 'gemini-helium',
          input: interactionInput,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: reasoning, thinking_summaries: 'auto' },
          stream: true,
          store: false,
        });

        const thoughtSummaries = new Map<number, string>();
        for await (const event of stream) {
          const streamEvent = event as unknown as {
            event_type?: string;
            index?: number;
            step?: { type?: string };
            delta?: {
              type?: string;
              text?: string;
              content?: { type?: string; text?: string };
            };
            interaction?: { usage?: { total_input_tokens?: number; total_output_tokens?: number } };
          };

          if (streamEvent.event_type === 'step.start') {
            const activity = getGeminiStepActivity(streamEvent.step?.type);
            if (activity) writeEvent({ type: 'activity', ...activity });
          }

          if (streamEvent.event_type === 'step.delta') {
            if (streamEvent.delta?.type === 'text' && streamEvent.delta.text) {
              writeEvent({ type: 'delta', text: streamEvent.delta.text });
            } else if (
              streamEvent.delta?.type === 'thought_summary' &&
              streamEvent.delta.content?.type === 'text' &&
              streamEvent.delta.content.text
            ) {
              const index = typeof streamEvent.index === 'number' ? streamEvent.index : -1;
              thoughtSummaries.set(
                index,
                (thoughtSummaries.get(index) ?? '') + streamEvent.delta.content.text
              );
            }
          }

          if (streamEvent.event_type === 'step.stop') {
            const index = typeof streamEvent.index === 'number' ? streamEvent.index : -1;
            const summary = sanitizeAiActivitySummary(thoughtSummaries.get(index) ?? '');
            if (summary) writeEvent({ type: 'activity', category: 'thinking', message: summary });
            thoughtSummaries.delete(index);
          }

          const maybeUsage = streamEvent.interaction?.usage;
          if (maybeUsage) {
            if (typeof maybeUsage.total_input_tokens === 'number') inputTokens = maybeUsage.total_input_tokens;
            if (typeof maybeUsage.total_output_tokens === 'number') outputTokens = maybeUsage.total_output_tokens;
          }
        }
      }

      routerHealthTracker.recordSuccess(modelName, Date.now() - startedAt);

      let settledInfo: { chargedCredits: number; releasedCredits: number } | null = null;
      if (authUser && reservationId) {
        settledInfo = await settleUserAiCredits({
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
          kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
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
        provider,
        model: modelName,
        routedBy: 'manual',
        isFree: false,
        ...(settledInfo ? { creditsCharged: settledInfo.chargedCredits, releasedCredits: settledInfo.releasedCredits, reservationId } : {}),
      });
      res.end();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI provider request failed.';
      routerHealthTracker.recordFailure(modelName, {
        statusCode: null,
        message: msg,
        latencyMs: Date.now() - startedAt,
      });
      if (reservationId) {
        await failUserAiCredits({
          reservationId,
          aiAttempted: true,
          reason: msg,
        });
      }
      const mapped =
        provider === 'gemini'
          ? formatGeminiError(error)
          : { status: 502, message: msg };
      if (authUser && workspaceId && getMemberRole(workspaceId, authUser.uid)) {
        recordUsageEvent({
          ownerUid: authUser.uid,
          workspaceId,
          projectId,
          projectName,
          kind: effectiveOp === 'chat' ? 'ai_request' : mode === 'build' ? 'build' : 'ai_request',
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

  // Explicit JSON 404 for unknown API paths (never silently return HTML SPA fallback)
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: `API route not found: ${req.method} /api${req.path}`,
      code: 'api_route_not_found',
    });
  });

  return app;
}

export { streamGroqChatCompletion };
