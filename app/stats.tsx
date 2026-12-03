import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ProgressBar } from '@/components/projects/progress-bar';
import { BackButton, Card, EmptyState, LoadingView, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { statsRepository } from '@/data/repositories';
import type { WeeklyStats } from '@/data/types';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import { fromDateKey, toDateKey } from '@/utils/date';

export default function StatsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { locale, t } = useLanguage();
  const { version } = useDataVersion();
  const today = useMemo(() => toDateKey(new Date()), []);

  const [stats, setStats] = useState<WeeklyStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    statsRepository
      .getWeeklyStats(db, today)
      .then((next) => { if (active) setStats(next); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, today, version]);

  const maxDaily = useMemo(() => {
    if (!stats) return 1;
    return Math.max(1, ...stats.days.map((d) => d.total));
  }, [stats]);

  function formatMinutes(minutes: number): string {
    if (minutes < 60) return `${minutes} ${t('minutesShort')}`;
    const hours = Math.floor(minutes / 60);
    const rem = minutes % 60;
    return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
  }

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader subtitle={t('statsSubtitle')} title={t('statsTitle')} />

      {loading || !stats ? <LoadingView /> : (
        <>
          <View style={styles.kpiGrid}>
            <KpiCard icon="checkmark-done-outline" label={t('statsLast7Days')} tint={theme.success} value={String(stats.completedLast7Days)} />
            <KpiCard icon="calendar-outline" label={t('statsLast30Days')} tint={theme.accentSoft} value={String(stats.completedLast30Days)} />
            <KpiCard icon="flame-outline" label={t('statsStreak')} tint={theme.warning} value={t('statsStreakDays').replace('{count}', String(stats.currentStreakDays))} />
            <KpiCard icon="timer-outline" label={t('statsFocused')} tint={theme.info} value={formatMinutes(stats.focusedMinutesTotal)} />
          </View>

          <Card style={styles.chartCard}>
            <SectionHeader title={t('statsDailyActivity')} />
            <View style={styles.barChart}>
              {stats.days.map((day) => {
                const pct = Math.max(6, Math.round((day.total / maxDaily) * 100));
                const isToday = day.date === today;
                const label = fromDateKey(day.date).toLocaleDateString(locale, { weekday: 'short' }).slice(0, 3);
                return (
                  <View key={day.date} style={styles.barColumn}>
                    <Text style={[styles.barCount, { color: day.total > 0 ? theme.text : theme.textMuted }]}>{day.total}</Text>
                    <View style={[styles.barTrack, { backgroundColor: theme.surfaceRaised }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: `${day.total > 0 ? pct : 4}%`,
                            backgroundColor: isToday ? theme.accent : day.total > 0 ? theme.success : theme.border,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.barLabel, { color: isToday ? theme.accentSoft : theme.textMuted }]}>{label}</Text>
                  </View>
                );
              })}
            </View>

            <View style={[styles.summaryStrip, { borderTopColor: theme.border }]}>
              <Text style={[styles.summaryText, { color: theme.textSecondary }]}>
                {t('statsOpenTasks')}: <Text style={{ color: theme.text, fontWeight: '800' }}>{stats.openTasksCount}</Text>
              </Text>
              <Text style={[styles.summaryText, { color: stats.overdueTasksCount > 0 ? theme.danger : theme.textSecondary }]}>
                {t('statsOverdueTasks')}: <Text style={{ fontWeight: '800' }}>{stats.overdueTasksCount}</Text>
              </Text>
            </View>
          </Card>

          <View style={styles.projectSection}>
            <SectionHeader count={stats.projects.length} title={t('statsProjectsProgress')} />
            {stats.projects.length === 0 ? (
              <EmptyState text={t('statsNoProjects')} />
            ) : (
              stats.projects.map((proj) => {
                const pct = proj.totalTasks > 0 ? Math.round((proj.completedTasks / proj.totalTasks) * 100) : 0;
                return (
                  <Pressable key={proj.id} onPress={() => router.push(`/project/${proj.id}`)}>
                    <Card style={styles.projectCard}>
                      <View style={styles.projectHeader}>
                        <View style={[styles.projectIcon, { backgroundColor: `${proj.color}24` }]}>
                          <Ionicons color={proj.color} name={proj.icon as keyof typeof Ionicons.glyphMap} size={17} />
                        </View>
                        <Text numberOfLines={1} style={[styles.projectName, { color: theme.text }]}>{proj.name}</Text>
                        <Text style={[styles.projectPct, { color: theme.textMuted }]}>
                          {proj.completedTasks}/{proj.totalTasks} ({pct}%)
                        </Text>
                      </View>
                      <ProgressBar color={proj.color} completed={proj.completedTasks} total={proj.totalTasks} />
                    </Card>
                  </Pressable>
                );
              })
            )}
          </View>
        </>
      )}
    </Screen>
  );
}

function KpiCard({ icon, label, value, tint }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; tint: string }) {
  const theme = useAppTheme();
  return (
    <Card style={styles.kpiCard}>
      <View style={[styles.kpiIcon, { backgroundColor: `${tint}22` }]}>
        <Ionicons color={tint} name={icon} size={18} />
      </View>
      <Text style={[styles.kpiValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>{label}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flexBasis: '47%', flexGrow: 1, gap: 6, paddingVertical: 14 },
  kpiIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  kpiValue: { fontSize: 22, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '600' },
  chartCard: { gap: 14 },
  barChart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 140, gap: 8, paddingTop: 6 },
  barColumn: { flex: 1, alignItems: 'center', gap: 6, height: '100%' },
  barCount: { fontSize: 11, fontWeight: '700' },
  barTrack: { flex: 1, width: '100%', maxWidth: 28, borderRadius: 8, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 8 },
  barLabel: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  summaryStrip: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, paddingTop: 12 },
  summaryText: { fontSize: 13, fontWeight: '600' },
  projectSection: { gap: 10 },
  projectCard: { gap: 10, paddingVertical: 14 },
  projectHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  projectIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  projectName: { flex: 1, fontSize: 15, fontWeight: '700' },
  projectPct: { fontSize: 12, fontWeight: '700' },
});
