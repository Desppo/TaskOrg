import type { AIProjectPlan, AIWorkspaceContext } from './types';

export interface AIPromptPair {
  system: string;
  user: string;
}

const VALID_ICONS_HINT = 'folder, rocket, code-slash, heart, star, briefcase, school, fitness, home, planet, leaf, musical-notes, camera, car, build, cube, diamond, flash, flag, gift';
const VALID_COLORS_HINT = '#6366F1, #8B5CF6, #EC4899, #EF4444, #F97316, #D97706, #22C55E, #14B8A6, #06B6D4, #3B82F6, #64748B, #E879F9';

function languageInstruction(language: 'es' | 'en'): string {
  return language === 'es'
    ? 'Responde siempre en español natural y conciso.'
    : 'Always respond in natural, concise English.';
}

export function buildConnectionTestPrompt(language: 'es' | 'en'): AIPromptPair {
  return {
    system: `You are a connectivity test endpoint. Reply strictly with JSON: {"ok": true, "message": "ready"}. ${languageInstruction(language)}`,
    user: 'Ping',
  };
}

export function buildProjectPlanPrompt(
  goal: string,
  context: AIWorkspaceContext,
  targetDate?: string | null,
): AIPromptPair {
  const system = [
    'You are TaskOrg AI Planner. Convert the user goal into a realistic, actionable project plan.',
    languageInstruction(context.language),
    `Today is ${context.today}. Use local YYYY-MM-DD dates on or after today unless explicitly requested otherwise.`,
    'Return ONLY a single valid JSON object (no markdown fences, no commentary) matching this exact shape:',
    JSON.stringify({
      projectName: 'Short clear project title',
      description: 'Brief scope / specifications summary (or null)',
      color: 'One hex from allowed palette',
      icon: 'One icon name from allowed icons',
      columns: ['Pendiente', 'En progreso', 'Hecho'],
      milestones: [{ key: 'm1', title: 'Milestone title', targetDate: 'YYYY-MM-DD or null' }],
      tasks: [
        {
          title: 'Actionable task title',
          notes: 'Helpful acceptance criteria or details (or null)',
          dueDate: 'YYYY-MM-DD or null (must be null if recurrence is set)',
          priority: 2,
          columnIndex: 0,
          milestoneKey: 'm1 or null',
          estimatedMinutes: 30,
          tags: ['tag1'],
          subtasks: ['Concrete step 1', 'Concrete step 2'],
          recurrence: null,
        },
      ],
    }),
    `Allowed colors: ${VALID_COLORS_HINT}.`,
    `Allowed icons: ${VALID_ICONS_HINT}.`,
    'Priority must be integer 0 (none), 1 (low), 2 (medium), or 3 (high).',
    'Keep columns between 2 and 5 items (default 3 Kanban stages in the user language). Keep tasks concise and practical (typically 5 to 20 tasks, max 40).',
    'For recurring habits/tasks, set dueDate to null and set recurrence to {"frequency":"DAILY"|"WEEKLY"|"MONTHLY","intervalValue":1,"daysOfWeek":[1,3,5],"endType":"none"|"date"|"duration","endDate":null,"endValue":null}. Otherwise recurrence is null.',
  ].join('\n');

  const lines: string[] = [`Goal:\n${goal.trim()}`];
  if (targetDate) lines.push(`Target deadline: ${targetDate}`);
  if (context.existingProjects && context.existingProjects.length > 0) {
    lines.push(`Existing projects (avoid duplicate names): ${context.existingProjects.map((p) => p.name).join(', ')}`);
  }
  if (context.existingTags && context.existingTags.length > 0) {
    lines.push(`Existing tags (reuse when relevant): ${context.existingTags.join(', ')}`);
  }

  return { system, user: lines.join('\n\n') };
}

export function buildProjectPlanRefinePrompt(
  currentPlan: AIProjectPlan,
  instruction: string,
  context: AIWorkspaceContext,
): AIPromptPair {
  const base = buildProjectPlanPrompt('Refine existing plan', context);
  const compactPlan = {
    projectName: currentPlan.projectName,
    description: currentPlan.description,
    color: currentPlan.color,
    icon: currentPlan.icon,
    columns: currentPlan.columns,
    milestones: currentPlan.milestones,
    tasks: currentPlan.tasks
      .filter((t) => t.selected)
      .map(({ id: _id, selected: _selected, ...rest }) => rest),
  };
  return {
    system: base.system,
    user: [
      'Here is the current draft plan JSON:',
      JSON.stringify(compactPlan),
      `Apply this user adjustment and return the complete updated JSON plan:\n${instruction.trim()}`,
    ].join('\n\n'),
  };
}

export function buildInboxTriagePrompt(
  inboxItems: Array<{ id: string; content: string }>,
  context: AIWorkspaceContext,
): AIPromptPair {
  const system = [
    'You are TaskOrg Inbox Triage Assistant. Analyze quick notes captured in the inbox and propose how to organize each one.',
    languageInstruction(context.language),
    `Today is ${context.today}.`,
    'Return ONLY a single valid JSON object matching:',
    JSON.stringify({
      items: [
        {
          inboxId: 'exact id from input',
          action: 'task | new_project | keep',
          title: 'Clean actionable title',
          notes: 'Optional extra context or null',
          dueDate: 'YYYY-MM-DD or null',
          priority: 1,
          projectId: 'existing project id or null',
          newProjectName: 'only when action is new_project, else null',
          estimatedMinutes: 20,
          tags: ['tag'],
        },
      ],
    }),
    'Rules: include every inboxId from the input at most once. Only use projectId values provided in the list of existing projects. Use action="keep" if an item is too vague.',
  ].join('\n');

  const user = JSON.stringify({
    inboxItems,
    existingProjects: context.existingProjects ?? [],
    existingTags: context.existingTags ?? [],
  });

  return { system, user };
}

export function buildSubtaskBreakdownPrompt(
  taskTitle: string,
  taskNotes: string | null,
  existingSubtasks: string[],
  context: AIWorkspaceContext,
): AIPromptPair {
  const system = [
    'You are TaskOrg Task Breakdown Assistant. Split the task into 3 to 8 concrete, small, actionable checklist steps.',
    languageInstruction(context.language),
    'Return ONLY a valid JSON object: {"subtasks": ["Step 1", "Step 2", "..."]}.',
    'Avoid duplicating existing subtasks.',
  ].join('\n');

  const parts = [`Task: ${taskTitle.trim()}`];
  if (taskNotes?.trim()) parts.push(`Notes: ${taskNotes.trim()}`);
  if (existingSubtasks.length > 0) parts.push(`Existing subtasks: ${existingSubtasks.join('; ')}`);

  return { system, user: parts.join('\n') };
}

export function buildDailyReviewPrompt(
  data: {
    completedToday: string[];
    overdue: string[];
    pendingToday: string[];
    upcoming: string[];
  },
  context: AIWorkspaceContext,
): AIPromptPair {
  const system = [
    'You are TaskOrg Daily Review Copilot. Help the user reflect on today and pick the clearest priorities next.',
    languageInstruction(context.language),
    `Today is ${context.today}.`,
    'Return ONLY a valid JSON object:',
    JSON.stringify({
      summaryDraft: '2-3 concise sentences summarizing accomplishments and momentum',
      topPriorities: ['Priority 1', 'Priority 2', 'Priority 3'],
      pendingSuggestions: ['Short actionable note for pending items'],
    }),
  ].join('\n');

  return { system, user: JSON.stringify(data) };
}
