import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { GENERAL_AREA_ID } from '../data/database';
import { recurrenceRepository } from '../data/repositories';
import { ALLOWED_PROJECT_COLORS } from './validator';
import type { AIInboxTriageItem, AIProjectPlan, ApplyProjectPlanResult } from './types';

function now(): string {
  return new Date().toISOString();
}

async function ensureTagId(
  tx: SQLiteDatabase,
  tagCache: Map<string, string>,
  rawName: string,
): Promise<string | null> {
  const clean = rawName.trim().replace(/^#+/, '');
  if (!clean) return null;
  const key = clean.toLowerCase();
  const cached = tagCache.get(key);
  if (cached) return cached;

  const existing = await tx.getFirstAsync<{ id: string }>(
    'SELECT id FROM tags WHERE name = ? COLLATE NOCASE',
    clean,
  );
  if (existing) {
    tagCache.set(key, existing.id);
    return existing.id;
  }

  const id = Crypto.randomUUID();
  const timestamp = now();
  const color = ALLOWED_PROJECT_COLORS[tagCache.size % ALLOWED_PROJECT_COLORS.length] ?? '#6366F1';
  await tx.runAsync(
    'INSERT INTO tags (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    id,
    clean,
    color,
    timestamp,
    timestamp,
  );
  tagCache.set(key, id);
  return id;
}

export async function applyProjectPlan(
  db: SQLiteDatabase,
  plan: AIProjectPlan,
  today: string,
): Promise<ApplyProjectPlanResult> {
  const selectedTasks = plan.tasks.filter((t) => t.selected && t.title.trim().length > 0);
  if (!plan.projectName.trim()) throw new Error('Project name is required.');
  if (plan.columns.length === 0) throw new Error('At least one project column is required.');

  const projectId = Crypto.randomUUID();
  let subtaskCount = 0;
  let milestoneCount = 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    const timestamp = now();
    const posRow = await tx.getFirstAsync<{ position: number }>(
      'SELECT COALESCE(MAX(position) + 1, 0) AS position FROM projects',
    );
    await tx.runAsync(
      `INSERT INTO projects (id, area_id, name, description, color, icon, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      projectId,
      GENERAL_AREA_ID,
      plan.projectName.trim(),
      plan.description?.trim() ? plan.description.trim() : null,
      plan.color,
      plan.icon,
      posRow?.position ?? 0,
      timestamp,
      timestamp,
    );

    const columnIds: string[] = [];
    for (const [i, colName] of plan.columns.entries()) {
      const colId = Crypto.randomUUID();
      columnIds.push(colId);
      await tx.runAsync(
        `INSERT INTO project_columns (id, project_id, name, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        colId,
        projectId,
        colName.trim(),
        i,
        timestamp,
        timestamp,
      );
    }
    const defaultColumnId = columnIds[0];
    if (!defaultColumnId) throw new Error('At least one project column is required.');

    const milestoneMap = new Map<string, string>();
    for (const m of plan.milestones) {
      const title = m.title.trim();
      if (!title) continue;
      const mId = Crypto.randomUUID();
      milestoneMap.set(m.key, mId);
      await tx.runAsync(
        `INSERT INTO project_milestones (id, project_id, title, target_date, completed, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        mId,
        projectId,
        title,
        m.targetDate,
        timestamp,
        timestamp,
      );
      milestoneCount += 1;
    }

    const tagCache = new Map<string, string>();
    const columnPositions = new Map<string, number>();

    for (const task of selectedTasks) {
      const taskId = Crypto.randomUUID();
      const colId = columnIds[Math.min(Math.max(0, task.columnIndex), columnIds.length - 1)] ?? defaultColumnId;
      const taskPos = columnPositions.get(colId) ?? 0;
      columnPositions.set(colId, taskPos + 1);
      const milestoneId = task.milestoneKey ? (milestoneMap.get(task.milestoneKey) ?? null) : null;

      await tx.runAsync(
        `INSERT INTO tasks
          (id, area_id, project_id, column_id, milestone_id, title, notes, due_date, priority, status, position, estimated_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
        taskId,
        GENERAL_AREA_ID,
        projectId,
        colId,
        milestoneId,
        task.title.trim(),
        task.notes?.trim() ? task.notes.trim() : null,
        task.recurrence ? null : task.dueDate,
        task.priority,
        taskPos,
        task.estimatedMinutes,
        timestamp,
        timestamp,
      );

      for (const [sIdx, rawSub] of task.subtasks.entries()) {
        const subTitle = rawSub.trim();
        if (!subTitle) continue;
        await tx.runAsync(
          `INSERT INTO task_subtasks (id, task_id, title, completed, position, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?, ?)`,
          Crypto.randomUUID(),
          taskId,
          subTitle,
          sIdx,
          timestamp,
          timestamp,
        );
        subtaskCount += 1;
      }

      for (const rawTag of task.tags) {
        const tagId = await ensureTagId(tx, tagCache, rawTag);
        if (tagId) {
          await tx.runAsync(
            'INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)',
            taskId,
            tagId,
          );
        }
      }

      if (task.recurrence) {
        await recurrenceRepository.saveRule(tx, taskId, task.recurrence, today);
        const rule = await recurrenceRepository.getRule(tx, taskId);
        if (rule) await recurrenceRepository.generateForRule(tx, rule, today);
      }
    }
  });

  return {
    projectId,
    taskCount: selectedTasks.length,
    milestoneCount,
    subtaskCount,
  };
}

export async function applyInboxTriage(
  db: SQLiteDatabase,
  items: AIInboxTriageItem[],
  defaultColumns: string[],
): Promise<{ appliedCount: number; createdProjects: number }> {
  const toApply = items.filter((item) => item.selected && item.action !== 'keep');
  if (toApply.length === 0) return { appliedCount: 0, createdProjects: 0 };

  let createdProjects = 0;

  await db.withExclusiveTransactionAsync(async (tx) => {
    const timestamp = now();
    const tagCache = new Map<string, string>();
    const newProjectsByName = new Map<string, { projectId: string; firstColumnId: string }>();
    const firstColumnCache = new Map<string, string | null>();

    async function getFirstColumnId(projectId: string): Promise<string | null> {
      if (firstColumnCache.has(projectId)) return firstColumnCache.get(projectId) ?? null;
      const col = await tx.getFirstAsync<{ id: string }>(
        'SELECT id FROM project_columns WHERE project_id = ? AND deleted_at IS NULL ORDER BY position ASC, created_at ASC LIMIT 1',
        projectId,
      );
      const id = col?.id ?? null;
      firstColumnCache.set(projectId, id);
      return id;
    }

    for (const item of toApply) {
      let targetProjectId: string | null = item.projectId;
      let targetColumnId: string | null = null;

      if (item.action === 'new_project' && item.newProjectName?.trim()) {
        const key = item.newProjectName.trim().toLowerCase();
        let entry = newProjectsByName.get(key);
        if (!entry) {
          const projectId = Crypto.randomUUID();
          const posRow = await tx.getFirstAsync<{ position: number }>(
            'SELECT COALESCE(MAX(position) + 1, 0) AS position FROM projects',
          );
          const color = ALLOWED_PROJECT_COLORS[createdProjects % ALLOWED_PROJECT_COLORS.length] ?? '#6366F1';
          await tx.runAsync(
            `INSERT INTO projects (id, area_id, name, color, icon, position, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'folder', ?, ?, ?)`,
            projectId,
            GENERAL_AREA_ID,
            item.newProjectName.trim(),
            color,
            posRow?.position ?? 0,
            timestamp,
            timestamp,
          );
          let firstColumnId = '';
          const cols = defaultColumns.length > 0 ? defaultColumns : ['Todo', 'Done'];
          for (const [i, colName] of cols.entries()) {
            const colId = Crypto.randomUUID();
            if (i === 0) firstColumnId = colId;
            await tx.runAsync(
              'INSERT INTO project_columns (id, project_id, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
              colId,
              projectId,
              colName,
              i,
              timestamp,
              timestamp,
            );
          }
          entry = { projectId, firstColumnId };
          newProjectsByName.set(key, entry);
          createdProjects += 1;
        }
        targetProjectId = entry.projectId;
        targetColumnId = entry.firstColumnId;
      } else if (targetProjectId) {
        targetColumnId = await getFirstColumnId(targetProjectId);
      }

      const taskId = Crypto.randomUUID();
      await tx.runAsync(
        `INSERT INTO tasks
          (id, area_id, project_id, column_id, title, notes, due_date, priority, status, estimated_minutes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)`,
        taskId,
        GENERAL_AREA_ID,
        targetProjectId,
        targetColumnId,
        item.title.trim(),
        item.notes?.trim() ? item.notes.trim() : null,
        item.dueDate,
        item.priority,
        item.estimatedMinutes,
        timestamp,
        timestamp,
      );

      for (const rawTag of item.tags) {
        const tagId = await ensureTagId(tx, tagCache, rawTag);
        if (tagId) {
          await tx.runAsync('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)', taskId, tagId);
        }
      }

      await tx.runAsync('DELETE FROM inbox_items WHERE id = ?', item.inboxId);
    }
  });

  return { appliedCount: toApply.length, createdProjects };
}
