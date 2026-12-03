import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActionButton, BackButton, Card, LoadingView, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { subtaskRepository, taskRepository } from '@/data/repositories';
import type { Subtask, TaskItem } from '@/data/types';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import { toDateKey } from '@/utils/date';

const PRESETS = [15, 25, 45, 60] as const;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function FocusScreen() {
  const { taskId: rawTaskId } = useLocalSearchParams<{ taskId?: string | string[] }>();
  const initialTaskId = Array.isArray(rawTaskId) ? rawTaskId[0] : rawTaskId;

  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useLanguage();
  const { refresh, version } = useDataVersion();
  const today = useMemo(() => toDateKey(new Date()), []);

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(initialTaskId ?? null);
  const [task, setTask] = useState<TaskItem | null>(null);
  const [todayTasks, setTodayTasks] = useState<TaskItem[]>([]);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [loading, setLoading] = useState(true);

  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const loggedRef = useRef(false);

  useEffect(() => {
    let active = true;
    const loadTask = selectedTaskId ? taskRepository.getById(db, selectedTaskId) : Promise.resolve(null);
    const loadSubs = selectedTaskId ? subtaskRepository.listByTask(db, selectedTaskId) : Promise.resolve([]);
    Promise.all([loadTask, loadSubs, taskRepository.listToday(db, today)])
      .then(([nextTask, nextSubs, nextToday]) => {
        if (!active) return;
        setTask(nextTask);
        setSubtasks(nextSubs);
        setTodayTasks(nextToday);
        if (nextTask?.estimatedMinutes && !running && elapsedSeconds === 0) {
          const mins = Math.min(120, Math.max(5, nextTask.estimatedMinutes));
          setDurationMinutes(mins);
          setSecondsLeft(mins * 60);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, selectedTaskId, today, version]);

  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [running]);

  useEffect(() => {
    if (secondsLeft === 0 && elapsedSeconds > 0 && !loggedRef.current) {
      loggedRef.current = true;
      const mins = Math.max(1, Math.round(elapsedSeconds / 60));
      if (task) {
        void taskRepository.addFocusedMinutes(db, task.id, mins).then(() => {
          refresh();
          Alert.alert(
            t('focusSessionDone'),
            `${t('focusMinutesLogged').replace('{minutes}', String(mins))}\n${t('focusBreakHint')}`,
          );
        });
      } else {
        Alert.alert(t('focusSessionDone'), t('focusBreakHint'));
      }
    }
  }, [secondsLeft, elapsedSeconds, task, db, refresh, t]);

  function selectPreset(mins: number) {
    setRunning(false);
    setDurationMinutes(mins);
    setSecondsLeft(mins * 60);
    setElapsedSeconds(0);
    loggedRef.current = false;
  }

  function resetTimer() {
    setRunning(false);
    setSecondsLeft(durationMinutes * 60);
    setElapsedSeconds(0);
    loggedRef.current = false;
  }

  async function logElapsedNow() {
    setRunning(false);
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    if (task && elapsedSeconds >= 30 && !loggedRef.current) {
      loggedRef.current = true;
      await taskRepository.addFocusedMinutes(db, task.id, mins);
      refresh();
      Alert.alert(t('focusTitle'), t('focusMinutesLogged').replace('{minutes}', String(mins)));
    }
    setSecondsLeft(durationMinutes * 60);
    setElapsedSeconds(0);
    loggedRef.current = false;
  }

  async function toggleSubtask(id: string) {
    await subtaskRepository.toggle(db, id);
    if (selectedTaskId) setSubtasks(await subtaskRepository.listByTask(db, selectedTaskId));
    refresh();
  }

  async function completeCurrentTask() {
    if (!task) return;
    setRunning(false);
    if (elapsedSeconds >= 30 && !loggedRef.current) {
      loggedRef.current = true;
      await taskRepository.addFocusedMinutes(db, task.id, Math.max(1, Math.round(elapsedSeconds / 60)));
    }
    await taskRepository.setCompleted(db, task.id, true, today);
    refresh();
    setSelectedTaskId(null);
    setTask(null);
    setSubtasks([]);
    resetTimer();
  }

  const progress = durationMinutes > 0 ? Math.min(1, Math.max(0, 1 - secondsLeft / (durationMinutes * 60))) : 0;

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader subtitle={t('focusSubtitle')} title={t('focusTitle')} />

      {loading ? <LoadingView /> : (
        <>
          <Card style={styles.timerCard}>
            <Text style={[styles.focusTaskName, { color: task ? theme.text : theme.textMuted }]}>
              {task ? task.title : t('focusFreeSession')}
            </Text>
            {task && task.focusedMinutes > 0 ? (
              <Text style={[styles.focusedBadge, { color: theme.accentSoft }]}>
                {t('focusedSoFar')}: {task.focusedMinutes} {t('minutesShort')}
              </Text>
            ) : null}

            <Text style={[styles.clock, { color: theme.text }]}>{formatClock(secondsLeft)}</Text>

            <View style={[styles.progressTrack, { backgroundColor: theme.surfaceRaised }]}>
              <View style={[styles.progressFill, { backgroundColor: theme.accent, width: `${Math.round(progress * 100)}%` }]} />
            </View>

            <View style={styles.presetRow}>
              {PRESETS.map((mins) => {
                const active = durationMinutes === mins;
                return (
                  <Pressable
                    key={mins}
                    disabled={running}
                    onPress={() => selectPreset(mins)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? theme.accentSurfaceStrong : theme.surfaceRaised,
                        borderColor: active ? theme.accent : theme.border,
                        opacity: running ? 0.5 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.presetText, { color: active ? theme.accentSoft : theme.textSecondary }]}>
                      {mins} {t('minutesShort')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.controls}>
              <View style={styles.flex}>
                <ActionButton
                  icon={running ? 'pause' : 'play'}
                  label={running ? t('focusPause') : elapsedSeconds > 0 ? t('focusResume') : t('focusStart')}
                  onPress={() => setRunning((prev) => !prev)}
                />
              </View>
              <ActionButton icon="refresh" kind="ghost" label={t('focusReset')} onPress={resetTimer} />
            </View>

            {task && elapsedSeconds >= 30 ? (
              <ActionButton icon="time-outline" kind="ghost" label={t('focusLogAndStop')} onPress={() => { void logElapsedNow(); }} />
            ) : null}
            {task && task.status === 'OPEN' ? (
              <ActionButton icon="checkmark-circle-outline" kind="ghost" label={t('focusCompleteTask')} onPress={() => { void completeCurrentTask(); }} />
            ) : null}
          </Card>

          {task && subtasks.length > 0 ? (
            <Card style={styles.sectionCard}>
              <SectionHeader count={subtasks.filter((s) => s.completed).length} title={t('subtasks')} />
              {subtasks.map((sub) => (
                <Pressable key={sub.id} onPress={() => { void toggleSubtask(sub.id); }} style={styles.subRow}>
                  <Ionicons
                    color={sub.completed ? theme.success : theme.textMuted}
                    name={sub.completed ? 'checkbox' : 'square-outline'}
                    size={20}
                  />
                  <Text
                    style={[
                      styles.subTitle,
                      { color: sub.completed ? theme.textMuted : theme.text },
                      sub.completed && styles.strike,
                    ]}
                  >
                    {sub.title}
                  </Text>
                </Pressable>
              ))}
            </Card>
          ) : null}

          <View style={styles.pickerSection}>
            <SectionHeader title={t('focusPickTask')} />
            <Pressable
              onPress={() => {
                setRunning(false);
                setSelectedTaskId(null);
                setTask(null);
                setSubtasks([]);
              }}
            >
              <Card style={[styles.pickCard, selectedTaskId === null && { borderColor: theme.accent }]}>
                <Ionicons color={selectedTaskId === null ? theme.accentSoft : theme.textMuted} name="sparkles-outline" size={18} />
                <Text style={[styles.pickTitle, { color: theme.text }]}>{t('focusFreeSession')}</Text>
              </Card>
            </Pressable>
            {todayTasks.map((item) => {
              const active = item.id === selectedTaskId;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    setRunning(false);
                    setElapsedSeconds(0);
                    loggedRef.current = false;
                    setSelectedTaskId(item.id);
                  }}
                >
                  <Card style={[styles.pickCard, active && { borderColor: theme.accent }]}>
                    <Ionicons color={active ? theme.accentSoft : theme.textMuted} name={active ? 'radio-button-on' : 'radio-button-off'} size={18} />
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={[styles.pickTitle, { color: theme.text }]}>{item.title}</Text>
                      {item.estimatedMinutes ? (
                        <Text style={[styles.pickMeta, { color: theme.textMuted }]}>
                          {item.estimatedMinutes} {t('minutesShort')}
                        </Text>
                      ) : null}
                    </View>
                  </Card>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  timerCard: { gap: 16, alignItems: 'stretch', paddingVertical: 22 },
  focusTaskName: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  focusedBadge: { fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: -10 },
  clock: { fontSize: 58, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'], letterSpacing: -1 },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  presetRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, flexWrap: 'wrap' },
  presetChip: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  presetText: { fontSize: 13, fontWeight: '700' },
  controls: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  sectionCard: { gap: 10 },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  subTitle: { fontSize: 14, fontWeight: '600', flex: 1 },
  strike: { textDecorationLine: 'line-through' },
  pickerSection: { gap: 8 },
  pickCard: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  pickTitle: { fontSize: 14, fontWeight: '700' },
  pickMeta: { fontSize: 12, marginTop: 2 },
});
