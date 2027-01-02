import { isConversationalTurn } from '../src/utils/aiIntent.ts';

export type AiPromptMode = 'plan' | 'build';
export type AiOperationType = 'build' | 'edit' | 'chat' | 'fix_error';

export interface AiEngineeringPolicyInput {
  mode: AiPromptMode;
  operationType?: AiOperationType;
  suppliedFileCount: number;
  truncatedFileCount?: number;
  filesOmittedFromRequest?: boolean;
  latestUserMessage?: string;
  researchTurn?: boolean;
}

/**
 * Adds task-aware engineering guardrails to the existing AI prompts.
 * Prefer incremental changes whenever project files are present.
 */

export function createAiEngineeringPolicy(input: AiEngineeringPolicyInput): string {
  const operation = input.operationType ?? (input.mode === 'build' ? 'build' : 'chat');
  const hasExistingFiles = input.suppliedFileCount > 0;
  const contextNotes = [
    'PROJECT CONTEXT: The request supplied ' + input.suppliedFileCount + ' project file(s).',
    hasExistingFiles
      ? 'Treat these files as an existing project that must be preserved. The supplied snapshot may be partial; never assume unseen files, routes, services, or configuration do not exist.'
      : 'No project files were supplied. Do not claim to have inspected an existing codebase. Only scaffold a new project when the user actually asked to create one.',
    input.filesOmittedFromRequest
      ? 'The request contains more project files than were forwarded. The visible file snapshot is incomplete; do not overwrite or redesign files whose contents are unavailable.'
      : '',
    input.truncatedFileCount
      ? String(input.truncatedFileCount) + ' supplied file(s) were shortened for context. Do not reconstruct or replace their unseen sections from guesses.'
      : '',
  ].filter(Boolean).join('\n');

  const sharedRules = [
    'RESPONSE AND ENGINEERING QUALITY RULES:',
    '- Understand the latest user request and relevant conversation before deciding what to do. Follow explicit constraints and distinguish a question, a plan, a new feature, an edit, and a bug fix.',
    '- Be specific, technically accurate, and useful. Avoid generic filler, repeated explanations, invented capabilities, and claims that work was tested or completed when it was not.',
    '- Use the supplied project context as evidence. Do not invent files, APIs, dependencies, database tables, environment variables, or provider capabilities.',
    '- Prefer the smallest complete change that satisfies the request. Reuse existing components, utilities, styles, services, routes, and established conventions.',
    '- Before editing, inspect the relevant implementation, its callers, types, and nearby tests; do not patch from a filename or error message alone.',
    '- For code changes, add or update focused regression tests where the repository supports them, then run the relevant tests and type-check/build when available. Report exactly what ran and whether it passed; if a check could not run, say so plainly.',
    '- After changing an API, connector, database flow, or UI control, verify both sides of the interaction and its failure/loading states. Never present a UI-only mock as a working integration.',
    '- Keep security, accessibility, responsive behaviour, error states, and maintainability in scope. Never expose secrets or place server credentials in client code.',
    '- Do not silently change unrelated functionality, billing, authentication, permissions, persistence, deployment, or data models.',
    '- Never delete, rename, migrate, or replace existing project files unless the user explicitly requested it and the change is necessary.',
    '- Never append a Build this plan, Approve plan, Build all remaining, or equivalent implementation CTA to ordinary AI messages. Only expose explicit build controls when the user deliberately enters Build mode or asks to implement the plan.',
    contextNotes,
  ].join('\n');

  if (operation === 'chat' && (isConversationalTurn(input.latestUserMessage ?? '') || input.researchTurn)) {
    return sharedRules + '\n\nCONVERSATIONAL CHAT BOUNDARY:\n' +
      '- Respond naturally and directly to this greeting, acknowledgement, or information question.\n' +
      '- Do not draft a project plan, ask what application the user wants to build, invent development steps, or show implementation activity.\n' +
      '- Keep a greeting brief (one friendly sentence) and let the user choose what to discuss next.\n' +
      '- For an information question, answer the actual question concisely. Do not output file blocks or modify project files.' +
      (input.researchTurn ? '\n- This is a web-research request: use the available browser-search tool, synthesize the findings, and include source links. Do not design or scaffold a search application.' : '');
  }

  if (input.mode === 'plan' || operation === 'chat') {
    return sharedRules + '\n\nPLAN MODE:\n' +
      '- Answer ordinary questions directly. For an explicitly requested project or implementation plan, give a concise outline of the goal, what will remain untouched, key user flows, approach, relevant risks or dependencies, and verification.\n' +
      '- Do not automatically generate file trees, exact file paths, implementation checklists, numbered build sequences, or approval prompts; include that detail only when explicitly requested.\n' +
      '- Ask at most one focused clarifying question only when a missing detail prevents a useful plan.\n' +
      '- Do not output file blocks, code changes, or claim to have modified the project in Plan mode.';
  }

  const taskRules = operation === 'edit'
    ? 'EDIT MODE:\n- Make a targeted edit to the existing implementation. Preserve the current framework, architecture, visual language, data flow, and unrelated features.\n- Change only the files needed for the requested edit. Do not rebuild a page or application when a component-level change is sufficient.'
    : operation === 'fix_error'
      ? 'FIX MODE:\n- Diagnose the underlying cause from the supplied error and code before changing anything.\n- Fix the root cause with the smallest safe change, preserve existing behaviour, and add or update a regression test when the repository test setup supports it.\n- Do not suppress errors, remove validation, weaken security, or replace a working subsystem to hide the symptom.'
      : 'BUILD MODE:\n- If project files are supplied, interpret the request as work on that existing project unless the user explicitly says to start over or rebuild. Add or improve only the requested feature or area.\n- If no project files are supplied, create a new project only when the user asked for a new project. Follow the runtime and file conventions already specified by the platform.';

  const preservationRules = hasExistingFiles
    ? '\nEXISTING PROJECT PRESERVATION (MANDATORY):\n' +
      '- Do not regenerate the entire application, replace its stack, or convert it into a standalone HTML/CSS/JavaScript prototype.\n' +
      '- Preserve existing routes, components, dependencies, authentication, database integration, billing, AI services, state management, and working user flows unless the request explicitly targets them.\n' +
      '- Read the supplied files and make changes in their existing architectural style. Add a new file only when the feature genuinely needs one.\n' +
      '- Do not output unchanged files. Do not delete files. Do not invent the unseen contents of a partially supplied file. If a safe complete edit is impossible with the available context, explain exactly which file/context is needed instead of overwriting it.'
    : '';

  return sharedRules + '\n\n' + taskRules + preservationRules +
    '\n\nIMPLEMENTATION AND OUTPUT:\n' +
    '- Implement only the authorised scope. Keep changes cohesive and production-minded; avoid placeholder controls, dead buttons, fake data presented as real, and disconnected frontend/backend behaviour.\n' +
    '- When changing an existing file, return its complete updated contents in the required file block format, but only for files actually changed. Never return partial file contents or diffs in place of complete files.\n' +
    '- Include a concise summary of what changed and identify anything that could not be verified. Do not claim tests, builds, or runtime checks passed unless they were actually run.';
}
