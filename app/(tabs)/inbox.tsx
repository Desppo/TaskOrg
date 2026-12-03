import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { applyInboxTriage } from '@/ai/applier';
import { buildInboxTriagePrompt } from '@/ai/prompts';
import type { AIInboxTriageItem } from '@/ai/types';
import { validateInboxTriage } from '@/ai/validator';
import { ActionButton, AppInput, Card, EmptyState, IconButton, LoadingView, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { inboxRepository, projectRepository, tagRepository } from '@/data/repositories';
import type { InboxItem, ProjectSummary } from '@/data/types';
import { useAI } from '@/providers/ai-provider';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { useAppTheme } from '@/theme/theme';
import { toDateKey } from '@/utils/date';

export default function InboxScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { language, t } = useLanguage();
  const { refresh, version } = useDataVersion();
  const ai = useAI();
  const today = useMemo(() => toDateKey(new Date()), []);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [capture, setCapture] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [triaging, setTriaging] = useState(false);
  const [applyingTriage, setApplyingTriage] = useState(false);
  const [triageItems, setTriageItems] = useState<AIInboxTriageItem[] | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([inboxRepository.list(db), projectRepository.list(db, false)])
      .then(([nextItems, nextProjects]) => {
        if (active) {
          setItems(nextItems);
          setProjects(nextProjects);
        }
      })
      .catch(() => { if (active) Alert.alert(t('inboxTitle'), t('errorGeneric')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [db, version]);

  async function runAITriage() {
    if (triaging || items.length === 0) return;
    setTriaging(true);
    try {
      const batch = items.slice(0, 25).map((item) => ({ id: item.id, content: item.content }));
      const tags = ai.settings.includeContext ? (await tagRepository.list(db)).slice(0, 40).map((tag) => tag.name) : [];
      const existingProjects = ai.settings.includeContext ? projects.slice(0, 30).map((p) => ({ id: p.id, name: p.name })) : [];
      const prompt = buildInboxTriagePrompt(batch, { today, language, existingProjects, existingTags: tags });
      const raw = await ai.complete(prompt.system, prompt.user, { maxTokens: 3072, timeoutMs: 60_000 });
      const parsed = validateInboxTriage(raw, batch, new Set(projects.map((p) => p.id)));
      setTriageItems(parsed.items);
    } catch (error) {
      Alert.alert(t('aiOrganizeInbox'), error instanceof Error ? error.message : t('errorGeneric'));
    } finally {
      setTriaging(false);
    }
  }

  function toggleTriageItem(inboxId: string) {
    setTriageItems((prev) =>
      prev ? prev.map((item) => (item.inboxId === inboxId ? { ...item, selected: !item.selected } : item)) : null,
    );
  }

  async function confirmTriage() {
    if (!triageItems || applyingTriage) return;
    setApplyingTriage(true);
    try {
      const res = await applyInboxTriage(db, triageItems, [t('columnTodo'), t('columnDoing'), t('columnDone')]);
      setTriageItems(null);
      refresh();
      Alert.alert(t('aiOrganizeInbox'), t('aiTriageApplied').replace('{count}', String(res.appliedCount)));
    } catch (error) {
      Alert.alert(t('aiOrganizeInbox'), error instanceof Error ? error.message : t('errorGeneric'));
    } finally {
      setApplyingTriage(false);
    }
  }

  const projectNamesById = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  async function addItem() {
    if (!capture.trim() || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await inboxRepository.create(db, capture);
      setCapture('');
      refresh();
    } catch { Alert.alert(t('saveToInbox'), t('errorGeneric')); }
    finally { savingRef.current = false; setSaving(false); }
  }

  function confirmRemove(item: InboxItem) {
    Alert.alert(t('confirmDiscardTitle'), t('confirmDiscardInbox'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('discard'),
        style: 'destructive',
        onPress: () => { void inboxRepository.remove(db, item.id).then(refresh).catch(() => Alert.alert(t('discard'), t('errorGeneric'))); },
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader action={<IconButton icon="settings-outline" label={t('settingsTitle')} onPress={() => router.push('/settings')} />} subtitle={t('inboxSubtitle')} title={t('inboxTitle')} />

      <Card style={styles.captureCard} tone="accent">
        <View style={styles.captureHeading}>
          <View style={[styles.captureIcon, { backgroundColor: theme.accentSurfaceStrong }]}>
            <Ionicons color={theme.accentSoft} name="bulb-outline" size={22} />
          </View>
          <View style={styles.flex}>
            <Text style={[styles.captureTitle, { color: theme.text }]}>{t('saveToInbox')}</Text>
            <Text style={[styles.captureHint, { color: theme.textMuted }]}>{t('quickCaptureHomeHint')}</Text>
          </View>
        </View>
        <AppInput
          editable={!saving}
          multiline
          onChangeText={setCapture}
          placeholder={t('capturePlaceholder')}
          style={styles.capture}
          value={capture}
        />
        <ActionButton disabled={saving || !capture.trim()} icon="add" label={saving ? t('reviewSaving') : t('saveToInbox')} onPress={() => void addItem()} />
      </Card>

      <View style={styles.section}>
        <SectionHeader count={items.length} subtitle={t('inboxPendingHint')} title={t('inboxPending')} />
        {ai.isConfigured && items.length > 0 && !triageItems ? (
          <ActionButton
            disabled={triaging}
            icon="sparkles-outline"
            kind="ghost"
            label={triaging ? t('aiOrganizing') : t('aiOrganizeInbox')}
            onPress={() => { void runAITriage(); }}
          />
        ) : null}

        {triageItems ? (
          <Card style={styles.triageCard} tone="accent">
            <View style={styles.triageHeader}>
              <View style={styles.flex}>
                <Text style={[styles.captureTitle, { color: theme.text }]}>{t('aiTriageTitle')}</Text>
                <Text style={[styles.captureHint, { color: theme.textMuted }]}>{t('aiTriageHint')}</Text>
              </View>
              <IconButton icon="close" label={t('cancel')} onPress={() => setTriageItems(null)} />
            </View>
            {triageItems.map((entry) => {
              const targetLabel =
                entry.action === 'keep'
                  ? t('aiTriageKeep')
                  : entry.action === 'new_project' && entry.newProjectName
                    ? `${t('aiTriageNewProject')}: ${entry.newProjectName}`
                    : entry.projectId && projectNamesById.has(entry.projectId)
                      ? projectNamesById.get(entry.projectId)!
                      : t('aiTriageStandalone');
              return (
                <Pressable
                  key={entry.inboxId}
                  onPress={() => toggleTriageItem(entry.inboxId)}
                  style={[styles.triageRow, { backgroundColor: theme.surface, borderColor: theme.border, opacity: entry.selected ? 1 : 0.5 }]}
                >
                  <Ionicons
                    color={entry.selected ? theme.accent : theme.textMuted}
                    name={entry.selected ? 'checkbox' : 'square-outline'}
                    size={20}
                  />
                  <View style={styles.flex}>
                    <Text style={[styles.triageItemTitle, { color: theme.text }]}>{entry.title}</Text>
                    <Text style={[styles.triageItemMeta, { color: theme.accentSoft }]}>
                      {[targetLabel, entry.dueDate, ...entry.tags.map((tag) => `#${tag}`)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            <ActionButton
              disabled={applyingTriage || !triageItems.some((item) => item.selected && item.action !== 'keep')}
              icon="checkmark-done-outline"
              label={t('aiTriageApply')}
              onPress={() => { void confirmTriage(); }}
            />
          </Card>
        ) : null}

        {loading ? <LoadingView /> : items.length === 0 ? <EmptyState icon="mail-open-outline" text={t('inboxEmpty')} /> : (
          <View style={styles.list}>
            {items.map((item) => (
              <Card key={item.id} style={styles.itemCard}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t('organize')}: ${item.content}`} onPress={() => router.push(`/inbox/${item.id}`)} style={styles.itemHeading}>
                  <View style={styles.flex}>
                    <Text numberOfLines={4} style={[styles.itemText, { color: theme.text }]}>{item.content}</Text>
                    <Text style={[styles.captureHint, { color: theme.accentSoft }]}>{t('organize')}</Text>
                  </View>
                  <Ionicons name="chevron-forward" color={theme.textMuted} size={18} />
                </Pressable>
                <IconButton icon="trash-outline" label={`${t('discard')}: ${item.content}`} onPress={() => confirmRemove(item)} />
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  captureCard: { gap: 14 },
  captureHeading: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  captureIcon: { alignItems: 'center', borderRadius: 16, height: 48, justifyContent: 'center', width: 48 },
  captureTitle: { fontSize: 17, fontWeight: '800' },
  captureHint: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  capture: { minHeight: 92, textAlignVertical: 'top' },
  section: { gap: 12 },
  list: { gap: 11 },
  itemCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  itemHeading: { flex: 1, minHeight: 48, alignItems: 'center', flexDirection: 'row', gap: 8 },
  itemText: { fontSize: 16, fontWeight: '600', lineHeight: 23 },
  triageCard: { gap: 10 },
  triageHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  triageRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, padding: 11 },
  triageItemTitle: { fontSize: 14, fontWeight: '700' },
  triageItemMeta: { fontSize: 11, fontWeight: '600', marginTop: 2 },
});
