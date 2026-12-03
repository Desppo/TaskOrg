import type { Priority, RecurrenceDraft } from '../data/types';

export type AIProviderId = 'gemini' | 'openai' | 'anthropic' | 'ollama' | 'custom';

export interface AISettings {
  enabled: boolean;
  provider: AIProviderId;
  model: string;
  baseUrl: string;
  includeContext: boolean;
}

export interface AIWorkspaceContext {
  today: string; // YYYY-MM-DD
  language: 'es' | 'en';
  existingProjects?: Array<{ id: string; name: string }>;
  existingTags?: string[];
}

export interface AIProjectPlanMilestone {
  key: string;
  title: string;
  targetDate: string | null;
}

export interface AIProjectPlanTask {
  id: string; // client-only key for editing/toggling in preview
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: Priority;
  columnIndex: number;
  milestoneKey: string | null;
  estimatedMinutes: number | null;
  tags: string[];
  subtasks: string[];
  recurrence: RecurrenceDraft | null;
  selected: boolean;
}

export interface AIProjectPlan {
  projectName: string;
  description: string | null;
  color: string;
  icon: string;
  columns: string[];
  milestones: AIProjectPlanMilestone[];
  tasks: AIProjectPlanTask[];
}

export type AIInboxActionKind = 'task' | 'new_project' | 'keep';

export interface AIInboxTriageItem {
  inboxId: string;
  originalContent: string;
  action: AIInboxActionKind;
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: Priority;
  projectId: string | null;
  newProjectName: string | null;
  estimatedMinutes: number | null;
  tags: string[];
  selected: boolean;
}

export interface AIInboxTriagePlan {
  items: AIInboxTriageItem[];
}

export interface AISubtaskBreakdown {
  subtasks: string[];
}

export interface AIDailyReviewSuggestion {
  summaryDraft: string;
  topPriorities: string[];
  pendingSuggestions: string[];
}

export interface AIHttpSpec {
  url: string;
  headers: Record<string, string>;
  body: string;
  authHeaderName: string | null;
  authHeaderPrefix: string;
}

export interface AIHttpResponse {
  status: number;
  ok: boolean;
  bodyText: string;
}

export interface ApplyProjectPlanResult {
  projectId: string;
  taskCount: number;
  milestoneCount: number;
  subtaskCount: number;
}
