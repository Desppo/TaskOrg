export type Priority = 0 | 1 | 2 | 3;

export interface InboxItem {
  id: string;
  content: string;
  createdAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: Priority;
  status: 'OPEN' | 'DONE' | 'ARCHIVED';
  completedOn: string | null;
  projectId: string | null;
  columnId: string | null;
  milestoneId: string | null;
  estimatedMinutes: number | null;
  focusedMinutes: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDraft {
  title: string;
  notes: string | null;
  dueDate: string | null;
  priority: Priority;
  projectId: string | null;
  columnId: string | null;
  milestoneId: string | null;
  estimatedMinutes?: number | null;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubtaskProgress {
  completed: number;
  total: number;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArchivedTask extends TaskItem {
  projectName: string | null;
}

export interface DashboardSummary {
  inboxCount: number;
  overdueCount: number;
  todayCount: number;
  unscheduledCount: number;
  completedTodayCount: number;
  activeProjectCount: number;
  archivedCount: number;
}

export interface DailyLog {
  date: string;
  doneText: string;
  pendingText: string;
  notes: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  pinned: number;       // 0 | 1
  archivedAt: string | null;
  openTasks: number;
  totalTasks: number;
  columnCount: number;
  createdAt: string;
}

export interface ProjectColumn {
  id: string;
  name: string;
  position: number;
  tasks: TaskItem[];
}

export interface ProjectDetail {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  columns: ProjectColumn[];
  allTasks: TaskItem[];
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  targetDate: string | null;
  completed: boolean;
  createdAt: string;
}

export interface ProjectColumnDestination {
  id: string;
  name: string;
  position: number;
}

export interface ProjectDestination {
  id: string;
  name: string;
  columns: ProjectColumnDestination[];
}

export interface CalendarItem {
  id: string;
  kind: 'task' | 'event';
  title: string;
  date: string;
  completed: boolean;
  color: string;
  startAt?: string;
  endAt?: string;
  allDay?: boolean;
  description?: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  date: string;         // YYYY-MM-DD
  startTime: string | null; // HH:MM when allDay = false
  endTime: string | null;   // HH:MM when allDay = false
  allDay: boolean;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEventDraft {
  title: string;
  description: string | null;
  date: string;
  startTime: string | null;
  endTime: string | null;
  allDay: boolean;
  color: string;
}

export interface SearchFilter {
  query: string;
  status?: 'ALL' | 'OPEN' | 'DONE' | 'ARCHIVED';
  priority?: Priority | null;
  projectId?: string | null;
  tagId?: string | null;
  dueFilter?: 'ALL' | 'WITH_DATE' | 'NO_DATE';
}

export interface SearchTaskHit extends TaskItem {
  projectName: string | null;
}

export interface SearchResults {
  tasks: SearchTaskHit[];
  projects: ProjectSummary[];
  inbox: InboxItem[];
}

export interface DailyCompletionPoint {
  date: string;
  completedTasks: number;
  completedOccurrences: number;
  total: number;
}

export interface ProjectProgressStat {
  id: string;
  name: string;
  color: string;
  icon: string;
  completedTasks: number;
  totalTasks: number;
}

export interface WeeklyStats {
  days: DailyCompletionPoint[];
  completedLast7Days: number;
  completedLast30Days: number;
  focusedMinutesTotal: number;
  openTasksCount: number;
  overdueTasksCount: number;
  currentStreakDays: number;
  projects: ProjectProgressStat[];
}

// ─── Recurrence ──────────────────────────────────────────────────────────────

export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface RecurrenceRule {
  id: string;
  taskId: string;
  frequency: RecurrenceFrequency;
  intervalValue: number;
  daysOfWeek: number[]; // 0=Sun … 6=Sat, only meaningful for WEEKLY
  startDate: string;
  endDate: string | null;
  endType: 'none' | 'date' | 'duration';
  endValue: string | null; // e.g. '2026-08-11' for date, '5' for duration
}

/** Shape used to create or update a rule (no id/taskId needed from the UI) */
export interface RecurrenceDraft {
  frequency: RecurrenceFrequency;
  intervalValue: number;
  daysOfWeek: number[];
  endDate: string | null;
  endType: 'none' | 'date' | 'duration';
  endValue: string | null;
}

/** A single occurrence of a recurring task, joined with its parent task data */
export interface OccurrenceWithTask {
  occurrenceId: string;
  taskId: string;
  title: string;
  notes: string | null;
  priority: number;
  occurrenceDate: string;
  frequency: RecurrenceFrequency;
}

