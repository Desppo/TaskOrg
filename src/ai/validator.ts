import type { Priority, RecurrenceDraft, RecurrenceFrequency } from '../data/types';
import { isValidDateKey } from '../utils/date';
import { recurrenceEndDate } from '../utils/recurrence';
import type {
  AIDailyReviewSuggestion,
  AIInboxActionKind,
  AIInboxTriageItem,
  AIInboxTriagePlan,
  AIProjectPlan,
  AIProjectPlanMilestone,
  AIProjectPlanTask,
  AISubtaskBreakdown,
} from './types';

export const ALLOWED_PROJECT_COLORS = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444',
  '#F97316', '#D97706', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#64748B', '#E879F9',
] as const;

export const ALLOWED_PROJECT_ICONS = [
  'folder', 'rocket', 'code-slash', 'heart',
  'star', 'briefcase', 'school', 'fitness',
  'home', 'planet', 'leaf', 'musical-notes',
  'camera', 'car', 'build', 'cube',
  'diamond', 'flash', 'flag', 'gift',
] as const;

const MAX_COLUMNS = 8;
const MAX_MILESTONES = 15;
const MAX_TASKS = 60;
const MAX_SUBTASKS_PER_TASK = 15;
const MAX_TAGS_PER_TASK = 5;

export function extractJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch?.[1]) candidates.unshift(fenceMatch[1].trim());

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error('Could not parse a valid JSON object from the AI response.');
}

function asString(value: unknown, maxLength = 240): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  if (!clean) return null;
  return clean.slice(0, maxLength);
}

function asDateKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().slice(0, 10);
  return isValidDateKey(clean) ? clean : null;
}

function asPriority(value: unknown): Priority {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(3, Math.max(0, Math.round(num))) as Priority;
}

function asEstimatedMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.min(480, Math.max(5, Math.round(num)));
}

function asStringList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const clean = asString(item, maxLength);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

function asTagList(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    const raw = asString(item, 36);
    if (!raw) continue;
    const clean = raw.replace(/^#+/, '').trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= maxItems) break;
  }
  return result;
}

function sanitizeColor(value: unknown): string {
  const clean = typeof value === 'string' ? value.trim().toUpperCase() : '';
  const match = ALLOWED_PROJECT_COLORS.find((c) => c.toUpperCase() === clean);
  return match ?? ALLOWED_PROJECT_COLORS[0];
}

function sanitizeIcon(value: unknown): string {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const match = ALLOWED_PROJECT_ICONS.find((icon) => icon === clean);
  return match ?? 'folder';
}

function sanitizeRecurrence(value: unknown, today: string): RecurrenceDraft | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const freq = typeof raw.frequency === 'string' ? raw.frequency.toUpperCase() : '';
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY') return null;

  const interval = Number(raw.intervalValue ?? 1);
  if (!Number.isInteger(interval) || interval < 1 || interval > 365) return null;

  const daysOfWeek = Array.isArray(raw.daysOfWeek)
    ? Array.from(new Set(raw.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
    : [];

  const rawEndType = typeof raw.endType === 'string' ? raw.endType : 'none';
  const endType: RecurrenceDraft['endType'] =
    rawEndType === 'date' || rawEndType === 'duration' ? rawEndType : 'none';
  const endDate = endType === 'date' ? asDateKey(raw.endDate ?? raw.endValue) : null;
  const endValue =
    endType === 'date'
      ? endDate
      : endType === 'duration'
        ? asString(String(raw.endValue ?? ''), 8)
        : null;

  const draft: RecurrenceDraft = {
    frequency: freq as RecurrenceFrequency,
    intervalValue: interval,
    daysOfWeek: freq === 'WEEKLY' ? daysOfWeek : [],
    endDate,
    endType: endType === 'date' && !endDate ? 'none' : endType,
    endValue: endType === 'date' && !endDate ? null : endValue,
  };

  try {
    recurrenceEndDate(draft, today);
    return draft;
  } catch {
    return { ...draft, endType: 'none', endDate: null, endValue: null };
  }
}

export function validateProjectPlan(
  rawText: string,
  options: { today: string; defaultColumns: string[] },
): AIProjectPlan {
  const obj = extractJsonObject(rawText);
  const projectName = asString(obj.projectName ?? obj.name, 120);
  if (!projectName) throw new Error('AI project plan is missing a projectName.');

  const description = asString(obj.description, 2000);
  const color = sanitizeColor(obj.color);
  const icon = sanitizeIcon(obj.icon);

  const parsedColumns = asStringList(obj.columns, MAX_COLUMNS, 48);
  const columns = parsedColumns.length >= 2 ? parsedColumns : options.defaultColumns;

  const milestones: AIProjectPlanMilestone[] = [];
  const milestoneKeys = new Set<string>();
  if (Array.isArray(obj.milestones)) {
    for (const item of obj.milestones) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const m = item as Record<string, unknown>;
      const title = asString(m.title, 120);
      if (!title) continue;
      const key = asString(m.key, 32) ?? `m${milestones.length + 1}`;
      if (milestoneKeys.has(key)) continue;
      milestoneKeys.add(key);
      milestones.push({ key, title, targetDate: asDateKey(m.targetDate) });
      if (milestones.length >= MAX_MILESTONES) break;
    }
  }

  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];
  const tasks: AIProjectPlanTask[] = [];
  for (const item of rawTasks) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const t = item as Record<string, unknown>;
    const title = asString(t.title, 180);
    if (!title) continue;
    const colIndexRaw = Number(t.columnIndex ?? 0);
    const columnIndex = Number.isInteger(colIndexRaw) && colIndexRaw >= 0 && colIndexRaw < columns.length
      ? colIndexRaw
      : 0;
    const rawMilestoneKey = asString(t.milestoneKey, 32);
    const milestoneKey = rawMilestoneKey && milestoneKeys.has(rawMilestoneKey) ? rawMilestoneKey : null;
    const recurrence = sanitizeRecurrence(t.recurrence, options.today);
    const dueDate = recurrence ? null : asDateKey(t.dueDate);
    const tags = asTagList(t.tags, MAX_TAGS_PER_TASK);
    const subtasks = asStringList(t.subtasks, MAX_SUBTASKS_PER_TASK, 140);

    tasks.push({
      id: `ai-task-${tasks.length + 1}`,
      title,
      notes: asString(t.notes, 1500),
      dueDate,
      priority: asPriority(t.priority),
      columnIndex,
      milestoneKey,
      estimatedMinutes: asEstimatedMinutes(t.estimatedMinutes),
      tags,
      subtasks,
      recurrence,
      selected: true,
    });
    if (tasks.length >= MAX_TASKS) break;
  }

  if (tasks.length === 0) throw new Error('AI project plan did not include any valid tasks.');

  return { projectName, description, color, icon, columns, milestones, tasks };
}

export function validateInboxTriage(
  rawText: string,
  inboxItems: Array<{ id: string; content: string }>,
  validProjectIds: Set<string>,
): AIInboxTriagePlan {
  const obj = extractJsonObject(rawText);
  const inboxById = new Map(inboxItems.map((i) => [i.id, i.content]));
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const seen = new Set<string>();
  const items: AIInboxTriageItem[] = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const row = entry as Record<string, unknown>;
    const inboxId = asString(row.inboxId, 80);
    if (!inboxId || !inboxById.has(inboxId) || seen.has(inboxId)) continue;
    seen.add(inboxId);

    const rawAction = asString(row.action, 20);
    const action: AIInboxActionKind =
      rawAction === 'task' || rawAction === 'new_project' || rawAction === 'keep' ? rawAction : 'task';
    const rawProjectId = asString(row.projectId, 80);
    const projectId = action === 'task' && rawProjectId && validProjectIds.has(rawProjectId) ? rawProjectId : null;
    const newProjectName = action === 'new_project' ? asString(row.newProjectName, 120) : null;
    const effectiveAction: AIInboxActionKind =
      action === 'new_project' && !newProjectName ? 'task' : action;

    items.push({
      inboxId,
      originalContent: inboxById.get(inboxId) ?? '',
      action: effectiveAction,
      title: asString(row.title, 180) ?? inboxById.get(inboxId) ?? '',
      notes: asString(row.notes, 1000),
      dueDate: asDateKey(row.dueDate),
      priority: asPriority(row.priority),
      projectId,
      newProjectName,
      estimatedMinutes: asEstimatedMinutes(row.estimatedMinutes),
      tags: asTagList(row.tags, MAX_TAGS_PER_TASK),
      selected: effectiveAction !== 'keep',
    });
  }

  return { items };
}

export function validateSubtaskBreakdown(rawText: string): AISubtaskBreakdown {
  const obj = extractJsonObject(rawText);
  const subtasks = asStringList(obj.subtasks, 12, 140);
  if (subtasks.length === 0) throw new Error('AI did not return any subtasks.');
  return { subtasks };
}

export function validateDailyReviewSuggestion(rawText: string): AIDailyReviewSuggestion {
  const obj = extractJsonObject(rawText);
  const summaryDraft = asString(obj.summaryDraft, 1200) ?? '';
  const topPriorities = asStringList(obj.topPriorities, 5, 180);
  const pendingSuggestions = asStringList(obj.pendingSuggestions, 5, 180);
  if (!summaryDraft && topPriorities.length === 0 && pendingSuggestions.length === 0) {
    throw new Error('AI daily review response was empty.');
  }
  return { summaryDraft, topPriorities, pendingSuggestions };
}
