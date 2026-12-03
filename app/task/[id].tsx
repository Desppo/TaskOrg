import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { buildSubtaskBreakdownPrompt } from '@/ai/prompts';
import { validateSubtaskBreakdown } from '@/ai/validator';
import { TaskFormFields } from '@/components/task-form-fields';
import { ActionButton, AppInput, BackButton, Card, IconButton, LoadingView, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { projectRepository, recurrenceRepository, subtaskRepository, tagRepository, taskRepository } from '@/data/repositories';
import type { Priority, ProjectDestination, RecurrenceDraft, Subtask, Tag, TaskItem } from '@/data/types';
import { useAI } from '@/providers/ai-provider';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import { isValidDateKey, toDateKey } from '@/utils/date';
import { recurrenceEndDate } from '@/utils/recurrence';

const TAG_COLORS = ['#6366F1', '#8B5CF6', '#EC4899', '#F97316', '#22C55E', '#14B8A6', '#3B82F6', '#EF4444'] as const;
const ESTIMATE_PRESETS = [15, 30, 45, 60] as const;

export default function TaskEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string | string[] }>();
  const taskId = Array.isArray(id) ? id[0] : id;
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { language, t } = useLanguage();
  const { refresh } = useDataVersion();
  const ai = useAI();
  const [task, setTask] = useState<TaskItem | null>(null);
  const [projects, setProjects] = useState<ProjectDestination[]>([]);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<Priority>(0);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [columnId, setColumnId] = useState<string | null>(null);
  const [recurrenceDraft, setRecurrenceDraft] = useState<RecurrenceDraft | null>(null);
  const [recurrenceStartDate, setRecurrenceStartDate] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [splittingAI, setSplittingAI] = useState(false);
  const [aiSubtaskDrafts, setAiSubtaskDrafts] = useState<Array<{ title: string; selected: boolean }> | null>(null);
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const today = useMemo(() => toDateKey(new Date()), []);

  useEffect(() => {
    let active = true;
    if (!taskId) {
      setLoading(false);
      return () => { active = false; };
    }
    Promise.all([
      taskRepository.getById(db, taskId),
      projectRepository.listDestinations(db),
      recurrenceRepository.getRule(db, taskId),
      subtaskRepository.listByTask(db, taskId),
      tagRepository.list(db),
      tagRepository.listForTask(db, taskId),
    ])
      .then(([nextTask, nextProjects, nextRule, nextSubtasks, nextAllTags, nextTaskTags]) => {
        if (!active) return;
        setTask(nextTask);
        setProjects(nextProjects);
        setSubtasks(nextSubtasks);
        setAllTags(nextAllTags);
        setSelectedTagIds(nextTaskTags.map((tag) => tag.id));
        if (nextTask) {
          setTitle(nextTask.title);
          setNotes(nextTask.notes ?? '');
          setDueDate(nextTask.dueDate ?? '');
          setPriority(nextTask.priority);
          setProjectId(nextTask.projectId);
          setColumnId(nextTask.columnId);
          setEstimatedMinutes(nextTask.estimatedMinutes ? String(nextTask.estimatedMinutes) : '');
        }
        if (nextRule) {
          setRecurrenceStartDate(nextRule.startDate);
          setRecurrenceDraft({
            frequency: nextRule.frequency,
            intervalValue: nextRule.intervalValue,
            daysOfWeek: nextRule.daysOfWeek,
            endDate: nextRule.endDate,
            endType: nextRule.endType,
            endValue: nextRule.endValue,
          });
        }
      })
      .catch(() => { if (active) setError(t('errorGeneric')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, taskId, t]);

  function selectDestination(nextProjectId: string | null, nextColumnId: string | null) {
    setProjectId(nextProjectId);
    setColumnId(nextColumnId);
    setError('');
  }

  async function saveTask() {
    if (!task || !title.trim() || saving) return;
    const cleanDate = dueDate.trim();
    if (cleanDate && !isValidDateKey(cleanDate)) {
      setError(t('invalidDate'));
      return;
    }
    const startDate = recurrenceStartDate ?? (cleanDate || today);
    if (recurrenceDraft) {
      try {
        recurrenceEndDate(recurrenceDraft, startDate);
      } catch {
        setError(t('invalidRecurrence'));
        return;
      }
    }
    const selectedProject = projects.find((project) => project.id === projectId);
    const selectedColumnIndex = selectedProject?.columns.findIndex((column) => column.id === columnId) ?? -1;
    let nextStatus = task.status;
    let nextCompletedOn = task.completedOn;
    if (selectedProject) {
      const isLastColumn = selectedColumnIndex >= 0 && selectedColumnIndex === selectedProject.columns.length - 1;
      nextStatus = isLastColumn ? 'DONE' : 'OPEN';
      nextCompletedOn = isLastColumn ? today : null;
    } else if (task.projectId) {
      nextStatus = 'OPEN';
      nextCompletedOn = null;
    }

    const parsedEstimate = estimatedMinutes.trim() ? Number.parseInt(estimatedMinutes.trim(), 10) : null;
    const cleanEstimate = parsedEstimate && Number.isFinite(parsedEstimate) && parsedEstimate > 0 ? Math.min(1440, parsedEstimate) : null;

    setSaving(true);
    try {
      await db.withExclusiveTransactionAsync(async (transaction) => {
        await taskRepository.update(
          transaction,
          task.id,
          {
            title,
            notes: notes.trim() || null,
            dueDate: cleanDate || null,
            priority,
            projectId,
            columnId: projectId ? columnId : null,
            milestoneId: projectId === task.projectId ? task.milestoneId : null,
            estimatedMinutes: cleanEstimate,
          },
          nextStatus,
          nextCompletedOn,
        );

        await transaction.runAsync('DELETE FROM task_tags WHERE task_id = ?', task.id);
        for (const tagId of Array.from(new Set(selectedTagIds))) {
          await transaction.runAsync('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)', task.id, tagId);
        }

        // Save or delete recurrence rule
        if (recurrenceDraft) {
          await recurrenceRepository.saveRule(transaction, task.id, recurrenceDraft, startDate);
          // Generate occurrences immediately so they show up in Tasks
          const rule = await recurrenceRepository.getRule(transaction, task.id);
          if (rule) await recurrenceRepository.generateForRule(transaction, rule, today);
        } else {
          await recurrenceRepository.deleteRule(transaction, task.id);
        }
      });

      refresh();
      router.back();
    } catch {
      setError(t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  }

  async function addSubtask() {
    if (!task || !newSubtask.trim()) return;
    const created = await subtaskRepository.create(db, task.id, newSubtask);
    setSubtasks((prev) => [...prev, created]);
    setNewSubtask('');
    refresh();
  }

  async function toggleSubtask(id: string) {
    await subtaskRepository.toggle(db, id);
    setSubtasks((prev) => prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item)));
    refresh();
  }

  async function removeSubtask(id: string) {
    await subtaskRepository.remove(db, id);
    setSubtasks((prev) => prev.filter((item) => item.id !== id));
    refresh();
  }

  async function splitTaskWithAI() {
    if (!task || !title.trim() || splittingAI) return;
    setSplittingAI(true);
    try {
      const prompt = buildSubtaskBreakdownPrompt(
        title,
        notes.trim() || null,
        subtasks.map((s) => s.title),
        { today, language },
      );
      const raw = await ai.complete(prompt.system, prompt.user, { maxTokens: 1024, timeoutMs: 45_000 });
      const parsed = validateSubtaskBreakdown(raw);
      setAiSubtaskDrafts(parsed.subtasks.map((step) => ({ title: step, selected: true })));
    } catch (err) {
      Alert.alert(t('aiSplitSubtasks'), err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setSplittingAI(false);
    }
  }

  async function applyAISubtasks() {
    if (!task || !aiSubtaskDrafts) return;
    const chosen = aiSubtaskDrafts.filter((d) => d.selected).map((d) => d.title);
    if (chosen.length === 0) return;
    const created = await subtaskRepository.createMany(db, task.id, chosen);
    setSubtasks((prev) => [...prev, ...created]);
    setAiSubtaskDrafts(null);
    refresh();
  }

  async function createTag() {
    const clean = newTagName.trim().replace(/^#+/, '');
    if (!clean) return;
    const color = TAG_COLORS[allTags.length % TAG_COLORS.length];
    const created = await tagRepository.create(db, clean, color);
    setAllTags((prev) => (prev.some((item) => item.id === created.id) ? prev : [...prev, created]));
    setSelectedTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
    setNewTagName('');
  }

  function toggleTag(id: string) {
    setSelectedTagIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function archiveTask() {
    if (!task) return;
    await taskRepository.archive(db, task.id);
    refresh();
    router.back();
  }

  function confirmDelete() {
    if (!task) return;
    Alert.alert(t('confirmDeleteTitle'), t('confirmDeleteTask'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          void taskRepository.remove(db, task.id).then(() => {
            refresh();
            router.back();
          });
        },
      },
    ]);
  }

  if (loading) return <Screen><LoadingView /></Screen>;

  if (!task) {
    return (
      <Screen>
        <BackButton label={t('back')} onPress={() => router.back()} />
        <Card><Text style={[styles.message, { color: theme.textMuted }]}>{t('taskNotFound')}</Text></Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader
        action={(
          <IconButton
            icon="timer-outline"
            label={t('startFocus')}
            onPress={() => router.push({ pathname: '/focus', params: { taskId: task.id } })}
          />
        )}
        title={t('editTask')}
      />
      <Card style={styles.formCard}>
        <TaskFormFields
          columnId={columnId}
          dueDate={dueDate}
          notes={notes}
          onDestinationChange={selectDestination}
          onDueDateChange={(value) => { setDueDate(value); setError(''); }}
          onNotesChange={setNotes}
          onPriorityChange={setPriority}
          onRecurrenceChange={setRecurrenceDraft}
          onTitleChange={setTitle}
          priority={priority}
          projectId={projectId}
          projects={projects}
          recurrenceDraft={recurrenceDraft}
          title={title}
        />
      </Card>

      {/* Subtasks / Checklist */}
      <Card style={styles.sectionCard}>
        <SectionHeader count={subtasks.length} title={t('subtasks')} />
        {subtasks.length === 0 ? (
          <Text style={[styles.hintText, { color: theme.textMuted }]}>{t('subtasksEmpty')}</Text>
        ) : (
          subtasks.map((sub) => (
            <View key={sub.id} style={styles.subtaskRow}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: sub.completed }} onPress={() => { void toggleSubtask(sub.id); }} style={styles.subtaskCheck}>
                <Ionicons color={sub.completed ? theme.success : theme.textMuted} name={sub.completed ? 'checkbox' : 'square-outline'} size={20} />
                <Text style={[styles.subtaskTitle, { color: sub.completed ? theme.textMuted : theme.text }, sub.completed && styles.strike]}>
                  {sub.title}
                </Text>
              </Pressable>
              <Pressable accessibilityLabel={t('delete')} hitSlop={8} onPress={() => { void removeSubtask(sub.id); }}>
                <Ionicons color={theme.textMuted} name="close-circle-outline" size={18} />
              </Pressable>
            </View>
          ))
        )}
        <View style={styles.inlineRow}>
          <AppInput
            onChangeText={setNewSubtask}
            onSubmitEditing={() => { void addSubtask(); }}
            placeholder={t('addSubtaskPlaceholder')}
            returnKeyType="done"
            style={styles.flex}
            value={newSubtask}
          />
          <IconButton icon="add" label={t('add')} onPress={() => { void addSubtask(); }} />
        </View>
        {ai.isConfigured && !aiSubtaskDrafts ? (
          <ActionButton
            disabled={splittingAI || !title.trim()}
            icon="sparkles-outline"
            kind="ghost"
            label={splittingAI ? t('aiSplitting') : t('aiSplitSubtasks')}
            onPress={() => { void splitTaskWithAI(); }}
          />
        ) : null}
        {aiSubtaskDrafts ? (
          <View style={[styles.aiDraftBox, { backgroundColor: theme.accentSurface, borderColor: theme.border }]}>
            <View style={styles.inlineRow}>
              <Text style={[styles.aiDraftTitle, styles.flex, { color: theme.text }]}>{t('aiSubtasksPreviewTitle')}</Text>
              <Pressable hitSlop={8} onPress={() => setAiSubtaskDrafts(null)}>
                <Ionicons color={theme.textMuted} name="close" size={18} />
              </Pressable>
            </View>
            {aiSubtaskDrafts.map((draft, idx) => (
              <Pressable
                key={`${draft.title}-${idx}`}
                onPress={() => setAiSubtaskDrafts((prev) => prev ? prev.map((d, i) => (i === idx ? { ...d, selected: !d.selected } : d)) : null)}
                style={styles.subtaskCheck}
              >
                <Ionicons color={draft.selected ? theme.accent : theme.textMuted} name={draft.selected ? 'checkbox' : 'square-outline'} size={19} />
                <Text style={[styles.subtaskTitle, { color: theme.text }]}>{draft.title}</Text>
              </Pressable>
            ))}
            <ActionButton
              disabled={!aiSubtaskDrafts.some((d) => d.selected)}
              icon="checkmark-done-outline"
              label={t('aiAddSelectedSubtasks')}
              onPress={() => { void applyAISubtasks(); }}
            />
          </View>
        ) : null}
      </Card>

      {/* Tags & Estimated Duration */}
      <Card style={styles.sectionCard}>
        <SectionHeader count={selectedTagIds.length} title={t('tags')} />
        <View style={styles.chipWrap}>
          {allTags.length === 0 ? (
            <Text style={[styles.hintText, { color: theme.textMuted }]}>{t('noTags')}</Text>
          ) : (
            allTags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              return (
                <Pressable
                  key={tag.id}
                  onPress={() => toggleTag(tag.id)}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: active ? `${tag.color}28` : theme.surfaceRaised,
                      borderColor: active ? tag.color : theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.tagChipText, { color: active ? tag.color : theme.textSecondary }]}>#{tag.name}</Text>
                </Pressable>
              );
            })
          )}
        </View>
        <View style={styles.inlineRow}>
          <AppInput
            onChangeText={setNewTagName}
            onSubmitEditing={() => { void createTag(); }}
            placeholder={t('addTagPlaceholder')}
            returnKeyType="done"
            style={styles.flex}
            value={newTagName}
          />
          <IconButton icon="pricetag-outline" label={t('add')} onPress={() => { void createTag(); }} />
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        <SectionHeader title={t('estimatedTime')} />
        <View style={styles.chipWrap}>
          {ESTIMATE_PRESETS.map((mins) => {
            const active = estimatedMinutes === String(mins);
            return (
              <Pressable
                key={mins}
                onPress={() => setEstimatedMinutes(active ? '' : String(mins))}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: active ? theme.accentSurfaceStrong : theme.surfaceRaised,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={[styles.tagChipText, { color: active ? theme.accentSoft : theme.textSecondary }]}>
                  {mins} {t('minutesShort')}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <AppInput
          keyboardType="number-pad"
          onChangeText={(value) => setEstimatedMinutes(value.replace(/[^0-9]/g, ''))}
          placeholder={t('estimatedMinutesPlaceholder')}
          value={estimatedMinutes}
        />
        {task.focusedMinutes > 0 ? (
          <Text style={[styles.hintText, { color: theme.accentSoft }]}>
            {t('focusedSoFar')}: {task.focusedMinutes} {t('minutesShort')}
          </Text>
        ) : null}
      </Card>

      {error ? <Text style={[styles.error, { color: theme.danger }]}>{error}</Text> : null}
      <ActionButton disabled={saving || !title.trim()} icon="save-outline" label={t('saveChanges')} onPress={() => void saveTask()} />
      <View style={styles.secondaryActions}>
        <View style={styles.flex}><ActionButton icon="archive-outline" kind="ghost" label={t('archive')} onPress={() => void archiveTask()} /></View>
        <View style={styles.flex}><ActionButton icon="trash-outline" kind="danger" label={t('delete')} onPress={confirmDelete} /></View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  formCard: { paddingVertical: 22 },
  sectionCard: { gap: 12 },
  hintText: { fontSize: 12, lineHeight: 17 },
  subtaskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  subtaskCheck: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  subtaskTitle: { flex: 1, fontSize: 14, fontWeight: '600' },
  strike: { textDecorationLine: 'line-through' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiDraftBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  aiDraftTitle: { fontSize: 13, fontWeight: '800' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 6 },
  tagChipText: { fontSize: 12, fontWeight: '700' },
  divider: { height: 1, marginVertical: 4 },
  secondaryActions: { flexDirection: 'row', gap: 10 },
  message: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  error: { fontSize: 13, fontWeight: '600', lineHeight: 19, textAlign: 'center' },
});
