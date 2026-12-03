import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { applyProjectPlan } from '@/ai/applier';
import { buildProjectPlanPrompt, buildProjectPlanRefinePrompt } from '@/ai/prompts';
import type { AIProjectPlan, AIProjectPlanTask, AIWorkspaceContext } from '@/ai/types';
import { ALLOWED_PROJECT_COLORS, validateProjectPlan } from '@/ai/validator';
import { DateField } from '@/components/date-field';
import { ActionButton, AppInput, BackButton, Card, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { projectRepository, tagRepository } from '@/data/repositories';
import type { Priority } from '@/data/types';
import { useAI } from '@/providers/ai-provider';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import { toDateKey } from '@/utils/date';

export default function AIPlannerScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { language, t } = useLanguage();
  const { refresh } = useDataVersion();
  const ai = useAI();
  const today = useMemo(() => toDateKey(new Date()), []);

  const [goal, setGoal] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [plan, setPlan] = useState<AIProjectPlan | null>(null);
  const [refineText, setRefineText] = useState('');
  const [busy, setBusy] = useState<'generate' | 'refine' | 'apply' | null>(null);
  const [error, setError] = useState('');

  const defaultColumns = useMemo(() => [t('columnTodo'), t('columnDoing'), t('columnDone')], [t]);

  async function buildContext(): Promise<AIWorkspaceContext> {
    if (!ai.settings.includeContext) {
      return { today, language };
    }
    const [projects, tags] = await Promise.all([
      projectRepository.list(db, false),
      tagRepository.list(db),
    ]);
    return {
      today,
      language,
      existingProjects: projects.slice(0, 30).map((p) => ({ id: p.id, name: p.name })),
      existingTags: tags.slice(0, 40).map((tag) => tag.name),
    };
  }

  async function generatePlan() {
    if (!goal.trim() || busy) return;
    setBusy('generate');
    setError('');
    try {
      const ctx = await buildContext();
      const prompt = buildProjectPlanPrompt(goal, ctx, targetDate.trim() || null);
      const raw = await ai.complete(prompt.system, prompt.user, { maxTokens: 4096, timeoutMs: 60_000 });
      const parsed = validateProjectPlan(raw, { today, defaultColumns });
      setPlan(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  }

  async function refinePlan() {
    if (!plan || !refineText.trim() || busy) return;
    setBusy('refine');
    setError('');
    try {
      const ctx = await buildContext();
      const prompt = buildProjectPlanRefinePrompt(plan, refineText, ctx);
      const raw = await ai.complete(prompt.system, prompt.user, { maxTokens: 4096, timeoutMs: 60_000 });
      const parsed = validateProjectPlan(raw, { today, defaultColumns });
      setPlan(parsed);
      setRefineText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  }

  async function confirmApplyPlan() {
    if (!plan || busy) return;
    const selectedCount = plan.tasks.filter((item) => item.selected).length;
    if (!plan.projectName.trim() || selectedCount === 0) return;
    setBusy('apply');
    setError('');
    try {
      const result = await applyProjectPlan(db, plan, today);
      refresh();
      router.replace(`/project/${result.projectId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('errorGeneric');
      setError(msg);
      Alert.alert(t('aiPlannerTitle'), msg);
    } finally {
      setBusy(null);
    }
  }

  function updateTask(id: string, patch: Partial<AIProjectPlanTask>) {
    setPlan((current) =>
      current
        ? { ...current, tasks: current.tasks.map((item) => (item.id === id ? { ...item, ...patch } : item)) }
        : null,
    );
  }

  function cyclePriority(task: AIProjectPlanTask) {
    const next = ((task.priority + 1) % 4) as Priority;
    updateTask(task.id, { priority: next });
  }

  const selectedCount = plan ? plan.tasks.filter((item) => item.selected).length : 0;

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader
        action={(
          <View style={[styles.headerBadge, { backgroundColor: theme.accentSurface }]}>
            <Ionicons color={theme.accentSoft} name="sparkles" size={22} />
          </View>
        )}
        subtitle={t('aiPlannerSubtitle')}
        title={t('aiPlannerTitle')}
      />

      {!ai.isConfigured ? (
        <Card style={styles.card} tone="accent">
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t('aiPlannerNotConfiguredTitle')}</Text>
          <Text style={[styles.hintText, { color: theme.textSecondary }]}>{t('aiPlannerNotConfiguredHint')}</Text>
          <ActionButton icon="settings-outline" label={t('aiOpenSettings')} onPress={() => router.push('/settings')} />
        </Card>
      ) : !plan ? (
        <>
          <Card style={styles.card}>
            <Text style={[styles.fieldLabel, { color: theme.text }]}>{t('aiGoalLabel')}</Text>
            <AppInput
              editable={busy === null}
              multiline
              onChangeText={(value) => { setGoal(value); setError(''); }}
              placeholder={t('aiGoalPlaceholder')}
              style={styles.goalInput}
              value={goal}
            />
            <DateField
              label={t('aiTargetDateLabel')}
              onChange={(value) => setTargetDate(value ?? '')}
              value={targetDate}
            />
            {error ? <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text> : null}
            <ActionButton
              disabled={busy !== null || !goal.trim()}
              icon="sparkles-outline"
              label={busy === 'generate' ? t('aiGenerating') : t('aiGeneratePlan')}
              onPress={() => { void generatePlan(); }}
            />
            {busy === 'generate' ? (
              <View style={styles.busyRow}>
                <ActivityIndicator color={theme.accentSoft} size="small" />
                <Text style={[styles.hintText, { color: theme.textMuted }]}>{t('aiGenerating')}</Text>
              </View>
            ) : null}
          </Card>

          <View style={styles.examplesSection}>
            <SectionHeader title={t('aiExamplesLabel')} />
            {[t('aiExample1'), t('aiExample2'), t('aiExample3')].map((example) => (
              <Pressable key={example} onPress={() => setGoal(example)}>
                <Card style={styles.exampleCard}>
                  <Ionicons color={theme.accentSoft} name="bulb-outline" size={18} />
                  <Text style={[styles.exampleText, { color: theme.textSecondary }]}>{example}</Text>
                </Card>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <>
          <Card style={styles.card} tone="accent">
            <View style={styles.previewHeader}>
              <View style={[styles.projectIconWrap, { backgroundColor: `${plan.color}28` }]}>
                <Ionicons color={plan.color} name={plan.icon as keyof typeof Ionicons.glyphMap} size={22} />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>{t('aiPreviewTitle')}</Text>
                <Text style={[styles.hintText, { color: theme.textMuted }]}>{t('aiPreviewHint')}</Text>
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiProjectName')}</Text>
            <AppInput
              onChangeText={(projectName) => setPlan((prev) => (prev ? { ...prev, projectName } : null))}
              value={plan.projectName}
            />

            <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiProjectDescription')}</Text>
            <AppInput
              multiline
              onChangeText={(description) => setPlan((prev) => (prev ? { ...prev, description: description || null } : null))}
              style={styles.descInput}
              value={plan.description ?? ''}
            />

            <View style={styles.colorRow}>
              {ALLOWED_PROJECT_COLORS.map((color) => (
                <Pressable
                  key={color}
                  onPress={() => setPlan((prev) => (prev ? { ...prev, color } : null))}
                  style={[styles.colorDot, { backgroundColor: color, borderColor: plan.color === color ? theme.text : 'transparent' }]}
                />
              ))}
            </View>

            <View style={styles.metaGroup}>
              <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiColumnsLabel')}</Text>
              <View style={styles.pillWrap}>
                {plan.columns.map((col, idx) => (
                  <View key={`${col}-${idx}`} style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <Text style={[styles.pillText, { color: theme.textSecondary }]}>{col}</Text>
                  </View>
                ))}
              </View>
            </View>

            {plan.milestones.length > 0 ? (
              <View style={styles.metaGroup}>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiMilestonesLabel')}</Text>
                <View style={styles.milestoneList}>
                  {plan.milestones.map((m) => (
                    <View key={m.key} style={[styles.milestoneRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                      <Ionicons color={plan.color} name="flag-outline" size={14} />
                      <Text style={[styles.milestoneTitle, { color: theme.text }]}>{m.title}</Text>
                      {m.targetDate ? <Text style={[styles.milestoneDate, { color: theme.textMuted }]}>{m.targetDate}</Text> : null}
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </Card>

          <View style={styles.tasksSection}>
            <SectionHeader
              subtitle={t('aiSelectedCount').replace('{selected}', String(selectedCount)).replace('{total}', String(plan.tasks.length))}
              title={t('aiTasksLabel')}
            />
            {plan.tasks.map((task) => {
              const pColor =
                task.priority === 3 ? theme.priorityHigh
                  : task.priority === 2 ? theme.priorityMedium
                    : task.priority === 1 ? theme.priorityLow
                      : theme.textMuted;
              const pLabel =
                task.priority === 3 ? t('priorityHigh')
                  : task.priority === 2 ? t('priorityMedium')
                    : task.priority === 1 ? t('priorityLow')
                      : t('priorityNone');
              const columnLabel = plan.columns[task.columnIndex] ?? plan.columns[0] ?? '';

              return (
                <Card key={task.id} style={[styles.taskCard, !task.selected && styles.taskMuted]}>
                  <View style={styles.taskTopRow}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: task.selected }}
                      hitSlop={10}
                      onPress={() => updateTask(task.id, { selected: !task.selected })}
                    >
                      <Ionicons
                        color={task.selected ? theme.accent : theme.textMuted}
                        name={task.selected ? 'checkbox' : 'square-outline'}
                        size={22}
                      />
                    </Pressable>
                    <AppInput
                      onChangeText={(title) => updateTask(task.id, { title })}
                      style={styles.taskTitleInput}
                      value={task.title}
                    />
                  </View>

                  {task.notes ? (
                    <Text style={[styles.taskNotes, { color: theme.textSecondary }]}>{task.notes}</Text>
                  ) : null}

                  <View style={styles.pillWrap}>
                    <Pressable onPress={() => cyclePriority(task)} style={[styles.miniPill, { backgroundColor: `${pColor}22`, borderColor: pColor }]}>
                      <Text style={[styles.miniPillText, { color: pColor }]}>{pLabel}</Text>
                    </Pressable>
                    {columnLabel ? (
                      <View style={[styles.miniPill, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
                        <Text style={[styles.miniPillText, { color: theme.textSecondary }]}>{columnLabel}</Text>
                      </View>
                    ) : null}
                    {task.dueDate ? (
                      <View style={[styles.miniPill, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
                        <Text style={[styles.miniPillText, { color: theme.textSecondary }]}>{task.dueDate}</Text>
                      </View>
                    ) : null}
                    {task.recurrence ? (
                      <View style={[styles.miniPill, { backgroundColor: theme.accentSurface, borderColor: theme.accent }]}>
                        <Text style={[styles.miniPillText, { color: theme.accentSoft }]}>↻ {task.recurrence.frequency}</Text>
                      </View>
                    ) : null}
                    {task.estimatedMinutes ? (
                      <View style={[styles.miniPill, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
                        <Text style={[styles.miniPillText, { color: theme.textMuted }]}>{task.estimatedMinutes} {t('minutesShort')}</Text>
                      </View>
                    ) : null}
                    {task.tags.map((tag) => (
                      <View key={tag} style={[styles.miniPill, { backgroundColor: theme.accentSurface, borderColor: 'transparent' }]}>
                        <Text style={[styles.miniPillText, { color: theme.accentSoft }]}>#{tag}</Text>
                      </View>
                    ))}
                  </View>

                  {task.subtasks.length > 0 ? (
                    <View style={[styles.subtaskBox, { borderTopColor: theme.border }]}>
                      {task.subtasks.map((sub, idx) => (
                        <View key={`${task.id}-sub-${idx}`} style={styles.subtaskLine}>
                          <Ionicons color={theme.textMuted} name="return-down-forward-outline" size={13} />
                          <Text style={[styles.subtaskText, { color: theme.textSecondary }]}>{sub}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </Card>
              );
            })}
          </View>

          <Card style={styles.card}>
            <AppInput
              editable={busy === null}
              onChangeText={setRefineText}
              onSubmitEditing={() => { void refinePlan(); }}
              placeholder={t('aiRefinePlaceholder')}
              value={refineText}
            />
            <ActionButton
              disabled={busy !== null || !refineText.trim()}
              icon="refresh-outline"
              kind="ghost"
              label={busy === 'refine' ? t('aiRefining') : t('aiRefineButton')}
              onPress={() => { void refinePlan(); }}
            />
          </Card>

          {error ? <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text> : null}

          <ActionButton
            disabled={busy !== null || !plan.projectName.trim() || selectedCount === 0}
            icon="checkmark-done-outline"
            label={busy === 'apply' ? t('aiCreating') : t('aiCreateProject')}
            onPress={() => { void confirmApplyPlan(); }}
          />
          <ActionButton
            disabled={busy !== null}
            icon="arrow-undo-outline"
            kind="ghost"
            label={t('aiStartOver')}
            onPress={() => { setPlan(null); setError(''); }}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBadge: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  hintText: { fontSize: 12, lineHeight: 18 },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  goalInput: { minHeight: 112, textAlignVertical: 'top' },
  descInput: { minHeight: 72, textAlignVertical: 'top' },
  busyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  errorText: { fontSize: 12, fontWeight: '700', textAlign: 'center', lineHeight: 18 },
  examplesSection: { gap: 8 },
  exampleCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  exampleText: { flex: 1, fontSize: 13, lineHeight: 19 },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  projectIconWrap: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  colorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2 },
  metaGroup: { gap: 6 },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: '700' },
  milestoneList: { gap: 6 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 8 },
  milestoneTitle: { flex: 1, fontSize: 13, fontWeight: '700' },
  milestoneDate: { fontSize: 11, fontWeight: '600' },
  tasksSection: { gap: 10 },
  taskCard: { gap: 10, paddingVertical: 12 },
  taskMuted: { opacity: 0.45 },
  taskTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  taskTitleInput: { flex: 1, minHeight: 40, paddingVertical: 6, fontSize: 14, fontWeight: '700' },
  taskNotes: { fontSize: 12, lineHeight: 17 },
  miniPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 9, paddingVertical: 3 },
  miniPillText: { fontSize: 11, fontWeight: '700' },
  subtaskBox: { borderTopWidth: 1, paddingTop: 8, gap: 4 },
  subtaskLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  subtaskText: { flex: 1, fontSize: 12, lineHeight: 17 },
});
