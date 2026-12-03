import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { AppInput, BackButton, Card, EmptyState, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { projectRepository, searchRepository, tagRepository } from '@/data/repositories';
import type { Priority, ProjectSummary, SearchFilter, SearchResults, Tag } from '@/data/types';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';

const EMPTY_RESULTS: SearchResults = { tasks: [], projects: [], inbox: [] };

export default function SearchScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { t } = useLanguage();
  const { version } = useDataVersion();

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<NonNullable<SearchFilter['status']>>('ALL');
  const [priority, setPriority] = useState<Priority | null>(null);
  const [dueFilter, setDueFilter] = useState<NonNullable<SearchFilter['dueFilter']>>('ALL');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [tagId, setTagId] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [results, setResults] = useState<SearchResults>(EMPTY_RESULTS);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([projectRepository.list(db), tagRepository.list(db)])
      .then(([nextProjects, nextTags]) => {
        if (!active) return;
        setProjects(nextProjects);
        setTags(nextTags);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [db, version]);

  const hasActiveFilter = useMemo(
    () =>
      query.trim().length > 0 ||
      status !== 'ALL' ||
      priority !== null ||
      dueFilter !== 'ALL' ||
      projectId !== null ||
      tagId !== null,
    [query, status, priority, dueFilter, projectId, tagId],
  );

  useEffect(() => {
    let active = true;
    if (!hasActiveFilter) {
      setResults(EMPTY_RESULTS);
      setSearching(false);
      return () => { active = false; };
    }
    setSearching(true);
    const handle = setTimeout(() => {
      searchRepository
        .search(db, { query, status, priority, dueFilter, projectId, tagId })
        .then((next) => { if (active) setResults(next); })
        .catch(() => { if (active) setResults(EMPTY_RESULTS); })
        .finally(() => { if (active) setSearching(false); });
    }, 120);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [db, query, status, priority, dueFilter, projectId, tagId, hasActiveFilter, version]);

  function clearFilters() {
    setQuery('');
    setStatus('ALL');
    setPriority(null);
    setDueFilter('ALL');
    setProjectId(null);
    setTagId(null);
  }

  const totalHits = results.tasks.length + results.projects.length + results.inbox.length;

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader
        action={hasActiveFilter ? (
          <Pressable accessibilityRole="button" onPress={clearFilters} style={[styles.clearChip, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
            <Text style={[styles.clearChipText, { color: theme.accentSoft }]}>{t('searchClearFilters')}</Text>
          </Pressable>
        ) : undefined}
        title={t('searchTitle')}
      />

      <View style={styles.searchBox}>
        <AppInput
          autoFocus
          onChangeText={setQuery}
          placeholder={t('searchPlaceholder')}
          returnKeyType="search"
          value={query}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {(['ALL', 'OPEN', 'DONE', 'ARCHIVED'] as const).map((item) => (
          <FilterChip
            key={item}
            active={status === item}
            label={
              item === 'ALL' ? t('searchAll')
                : item === 'OPEN' ? t('searchStatusOpen')
                  : item === 'DONE' ? t('searchStatusDone')
                    : t('searchStatusArchived')
            }
            onPress={() => setStatus(item)}
          />
        ))}
        {([3, 2, 1] as const).map((p) => (
          <FilterChip
            key={`p-${p}`}
            active={priority === p}
            accentColor={p === 3 ? theme.priorityHigh : p === 2 ? theme.priorityMedium : theme.priorityLow}
            label={p === 3 ? t('priorityHigh') : p === 2 ? t('priorityMedium') : t('priorityLow')}
            onPress={() => setPriority(priority === p ? null : p)}
          />
        ))}
        {(['WITH_DATE', 'NO_DATE'] as const).map((due) => (
          <FilterChip
            key={due}
            active={dueFilter === due}
            label={due === 'WITH_DATE' ? t('searchWithDate') : t('searchNoDate')}
            onPress={() => setDueFilter(dueFilter === due ? 'ALL' : due)}
          />
        ))}
      </ScrollView>

      {tags.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {tags.map((tag) => (
            <FilterChip
              key={tag.id}
              active={tagId === tag.id}
              accentColor={tag.color}
              label={`#${tag.name}`}
              onPress={() => setTagId(tagId === tag.id ? null : tag.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      {projects.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {projects.map((proj) => (
            <FilterChip
              key={proj.id}
              active={projectId === proj.id}
              accentColor={proj.color}
              label={proj.name}
              onPress={() => setProjectId(projectId === proj.id ? null : proj.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      {!hasActiveFilter ? (
        <EmptyState text={t('searchEmptyPrompt')} />
      ) : !searching && totalHits === 0 ? (
        <EmptyState text={t('searchNoResults')} />
      ) : (
        <View style={styles.results}>
          {results.tasks.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader count={results.tasks.length} title={t('tasksTitle')} />
              {results.tasks.map((task) => {
                const pColor = task.priority === 3 ? theme.priorityHigh : task.priority === 2 ? theme.priorityMedium : task.priority === 1 ? theme.priorityLow : theme.textMuted;
                return (
                  <Pressable key={task.id} onPress={() => router.push(`/task/${task.id}`)}>
                    <Card style={styles.hitCard}>
                      <View style={[styles.dot, { backgroundColor: task.status === 'DONE' ? theme.success : pColor }]} />
                      <View style={styles.flex}>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.hitTitle,
                            { color: task.status === 'DONE' ? theme.textMuted : theme.text },
                            task.status === 'DONE' && styles.strike,
                          ]}
                        >
                          {task.title}
                        </Text>
                        <Text numberOfLines={1} style={[styles.hitMeta, { color: theme.textMuted }]}>
                          {[task.projectName, task.dueDate, task.status === 'ARCHIVED' ? t('searchStatusArchived') : null].filter(Boolean).join(' · ') || t('task')}
                        </Text>
                      </View>
                      <Ionicons color={theme.textMuted} name="chevron-forward" size={16} />
                    </Card>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {results.projects.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader count={results.projects.length} title={t('tabProjects')} />
              {results.projects.map((proj) => (
                <Pressable key={proj.id} onPress={() => router.push(`/project/${proj.id}`)}>
                  <Card style={styles.hitCard}>
                    <View style={[styles.projBadge, { backgroundColor: `${proj.color}25` }]}>
                      <Ionicons color={proj.color} name={proj.icon as keyof typeof Ionicons.glyphMap} size={18} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.hitTitle, { color: theme.text }]}>{proj.name}</Text>
                      <Text numberOfLines={1} style={[styles.hitMeta, { color: theme.textMuted }]}>
                        {proj.openTasks} / {proj.totalTasks} {t('dataTasks')}
                      </Text>
                    </View>
                    <Ionicons color={theme.textMuted} name="chevron-forward" size={16} />
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}

          {results.inbox.length > 0 ? (
            <View style={styles.group}>
              <SectionHeader count={results.inbox.length} title={t('tabInbox')} />
              {results.inbox.map((item) => (
                <Pressable key={item.id} onPress={() => router.push(`/inbox/${item.id}`)}>
                  <Card style={styles.hitCard}>
                    <Ionicons color={theme.accentSoft} name="file-tray-outline" size={18} />
                    <Text numberOfLines={2} style={[styles.hitTitle, styles.flex, { color: theme.text }]}>{item.content}</Text>
                    <Ionicons color={theme.textMuted} name="chevron-forward" size={16} />
                  </Card>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

function FilterChip({
  active,
  label,
  accentColor,
  onPress,
}: {
  active: boolean;
  label: string;
  accentColor?: string;
  onPress: () => void;
}) {
  const theme = useAppTheme();
  const color = accentColor ?? theme.accent;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? `${color}26` : theme.surface,
          borderColor: active ? color : theme.border,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? color : theme.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  searchBox: { marginTop: -2 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 7 },
  chipText: { fontSize: 12, fontWeight: '700' },
  clearChip: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6 },
  clearChipText: { fontSize: 12, fontWeight: '700' },
  results: { gap: 18 },
  group: { gap: 8 },
  hitCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  projBadge: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  hitTitle: { fontSize: 15, fontWeight: '700' },
  hitMeta: { fontSize: 12, marginTop: 2 },
  strike: { textDecorationLine: 'line-through' },
});
