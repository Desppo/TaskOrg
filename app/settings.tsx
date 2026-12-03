import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { providerRequiresApiKey } from '@/ai/providers';
import type { AIProviderId } from '@/ai/types';
import { ActionButton, AppInput, BackButton, Card, Screen, ScreenHeader, SectionHeader } from '@/components/ui';
import { createBackup, getDataStats, inspectBackup, resetAllData, restoreBackup, type DataStats } from '@/data/data-management';
import { pickBackupFile, saveBackupFile } from '@/platform/backup-file';
import { useAI } from '@/providers/ai-provider';
import { useDataVersion } from '@/providers/data-version-provider';
import { useLanguage } from '@/providers/language-provider';
import { type ThemePreference, useAppTheme, useThemePreference } from '@/theme/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const emptyStats: DataStats = { tasks: 0, projects: 0, inbox: 0, reviews: 0, archived: 0 };

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useAppTheme();
  const { language, locale, setLanguage, t } = useLanguage();
  const { preference, setPreference } = useThemePreference();
  const { refresh, version } = useDataVersion();
  const ai = useAI();
  const [stats, setStats] = useState<DataStats>(emptyStats);
  const [busy, setBusyState] = useState<'export' | 'import' | 'reset' | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [aiStatus, setAiStatus] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);
  const [testingAI, setTestingAI] = useState(false);
  const busyRef = useRef<typeof busy>(null);
  function setBusy(value: typeof busy) { busyRef.current = value; setBusyState(value); }

  async function handleSaveApiKey() {
    if (!apiKeyInput.trim()) return;
    try {
      await ai.saveApiKey(apiKeyInput);
      setApiKeyInput('');
      setAiStatus({ kind: 'ok', message: t('aiApiKeySaved') });
    } catch (error) {
      setAiStatus({ kind: 'error', message: error instanceof Error ? error.message : t('errorGeneric') });
    }
  }

  async function handleClearApiKey() {
    await ai.clearApiKey();
    setApiKeyInput('');
    setAiStatus(null);
  }

  async function handleTestAI() {
    if (testingAI) return;
    setTestingAI(true);
    setAiStatus(null);
    try {
      await ai.testConnection({ apiKey: apiKeyInput.trim() || undefined });
      setAiStatus({ kind: 'ok', message: t('aiTestSuccess') });
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      setAiStatus({ kind: 'error', message: detail ? `${t('aiTestError')} (${detail})` : t('aiTestError') });
    } finally {
      setTestingAI(false);
    }
  }

  const loadStats = useCallback(() => {
    getDataStats(db).then(setStats).catch(() => undefined);
  }, [db]);

  useEffect(() => { loadStats(); }, [loadStats, version]);

  async function exportData() {
    if (busyRef.current) return;
    setBusy('export');
    try {
      const content = await createBackup(db, { language, theme: preference });
      const date = new Date().toISOString().replace(/[:.]/g, '-');
      const { location } = await saveBackupFile(`taskorg-backup-${date}.json`, content, t('exportBackup'));
      if (location) Alert.alert(t('exportBackup'), `${t('exportSaved')}\n${location}`);
    } catch {
      Alert.alert(t('exportBackup'), t('backupError'));
    } finally {
      setBusy(null);
    }
  }

  async function chooseBackup() {
    if (busyRef.current) return;
    setBusy('import');
    try {
      const picked = await pickBackupFile(t('importBackup'));
      if (!picked) { setBusy(null); return; }
      const { content } = picked;
      const summary = inspectBackup(content);
      const exportedAt = new Date(summary.exportedAt);
      const details = [
        picked.name,
        ...(Number.isNaN(exportedAt.getTime()) ? [] : [exportedAt.toLocaleString(locale)]),
        `${summary.projects} ${t('dataProjects')} · ${summary.tasks} ${t('dataTasks')}`,
        `${summary.inbox} ${t('dataInbox')} · ${summary.reviews} ${t('dataReviews')}`,
        '',
        t('importConfirmBody'),
      ].join('\n');
      Alert.alert(t('importConfirmTitle'), details, [
        { text: t('cancel'), style: 'cancel', onPress: () => setBusy(null) },
        { text: t('import'), onPress: () => { void importData(content); } },
      ]);
    } catch {
      setBusy(null);
      Alert.alert(t('importBackup'), t('backupInvalid'));
    }
  }

  async function importData(content: string) {
    setBusy('import');
    try {
      const preferences = await restoreBackup(db, content);
      if (preferences) {
        setLanguage(preferences.language);
        setPreference(preferences.theme);
      }
      refresh();
      loadStats();
      Alert.alert(t('importBackup'), t('importSuccess'));
    } catch {
      Alert.alert(t('importBackup'), t('backupError'));
    } finally {
      setBusy(null);
    }
  }

  function confirmReset() {
    Alert.alert(t('resetConfirmTitle'), t('resetConfirmBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('continue'),
        style: 'destructive',
        onPress: () => {
          Alert.alert(t('resetFinalTitle'), t('resetFinalBody'), [
            { text: t('cancel'), style: 'cancel' },
            { text: t('resetData'), style: 'destructive', onPress: () => { void resetData(); } },
          ]);
        },
      },
    ]);
  }

  async function resetData() {
    setBusy('reset');
    try {
      await resetAllData(db);
      refresh();
      setStats(emptyStats);
      Alert.alert(t('resetData'), t('resetSuccess'));
    } catch {
      Alert.alert(t('resetData'), t('errorGeneric'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <BackButton label={t('back')} onPress={() => router.back()} />
      <ScreenHeader
        action={<View style={[styles.headerIcon, { backgroundColor: theme.accentSurface }]}><Ionicons color={theme.accentSoft} name="settings-outline" size={23} /></View>}
        subtitle={t('settingsSubtitle')}
        title={t('settingsTitle')}
      />

      <View style={styles.section}>
        <SectionHeader subtitle={t('backupContents')} title={t('backupTitle')} />
        <Card style={styles.actionsCard}>
          <DataAction
            disabled={busy !== null}
            busy={busy === 'export'}
            hint={t('exportBackupHint')}
            icon="download-outline"
            label={t('exportBackup')}
            onPress={() => void exportData()}
          />
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <DataAction
            disabled={busy !== null}
            busy={busy === 'import'}
            hint={t('importBackupHint')}
            icon="document-attach-outline"
            label={t('importBackup')}
            onPress={() => void chooseBackup()}
          />
        </Card>

        <Card style={styles.privacyCard}>
          <Ionicons color={theme.accentSoft} name="information-circle-outline" size={22} />
          <Text style={[styles.privacyText, { color: theme.textSecondary }]}>{t(Platform.OS === 'web' ? 'backupSaveHintDesktop' : 'backupSaveHint')}</Text>
        </Card>
        <Text style={[styles.transferHint, { color: theme.textMuted }]}>{t('transferHint')}</Text>
        <Card style={styles.statsCard}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>{t('dataSummary')}</Text>
          <View style={styles.statsGrid}>
            <Stat value={stats.tasks} label={t('dataTasks')} />
            <Stat value={stats.projects} label={t('dataProjects')} />
            <Stat value={stats.inbox} label={t('dataInbox')} />
            <Stat value={stats.reviews} label={t('dataReviews')} />
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader subtitle={t('aiSubtitle')} title={t('aiTitle')} />
        <Card style={styles.preferenceCard}>
          <View style={styles.switchRow}>
            <PreferenceLabel icon="sparkles-outline" label={t('aiEnabled')} />
            <Switch
              onValueChange={(value) => { ai.updateSettings({ enabled: value }); setAiStatus(null); }}
              thumbColor="#FFFFFF"
              trackColor={{ false: theme.border, true: theme.accent }}
              value={ai.settings.enabled}
            />
          </View>

          {ai.settings.enabled ? (
            <>
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <PreferenceLabel icon="hardware-chip-outline" label={t('aiProvider')} />
              <View style={styles.choiceRow}>
                {([
                  ['gemini', t('aiProviderGemini')],
                  ['openai', t('aiProviderOpenAI')],
                  ['anthropic', t('aiProviderAnthropic')],
                  ['ollama', t('aiProviderOllama')],
                  ['custom', t('aiProviderCustom')],
                ] as Array<[AIProviderId, string]>).map(([providerId, label]) => (
                  <PreferenceChoice
                    key={providerId}
                    active={ai.settings.provider === providerId}
                    label={label}
                    onPress={() => { ai.setProvider(providerId); setAiStatus(null); }}
                  />
                ))}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiModel')}</Text>
                <AppInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={(model) => ai.updateSettings({ model })}
                  placeholder="gemini-2.5-flash"
                  value={ai.settings.model}
                />
              </View>

              {ai.settings.provider === 'ollama' || ai.settings.provider === 'custom' ? (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiBaseUrl')}</Text>
                  <AppInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    onChangeText={(baseUrl) => ai.updateSettings({ baseUrl })}
                    placeholder="http://localhost:11434/v1"
                    value={ai.settings.baseUrl}
                  />
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <View style={styles.keyHeaderRow}>
                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>{t('aiApiKey')}</Text>
                  <Text style={[styles.keyStatus, { color: ai.hasApiKey ? theme.success : theme.textMuted }]}>
                    {ai.hasApiKey
                      ? t('aiApiKeySaved')
                      : providerRequiresApiKey(ai.settings.provider)
                        ? t('aiApiKeyMissing')
                        : t('aiApiKeyOptional')}
                  </Text>
                </View>
                <AppInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={setApiKeyInput}
                  placeholder={t('aiApiKeyPlaceholder')}
                  secureTextEntry
                  value={apiKeyInput}
                />
                <View style={styles.keyActions}>
                  <View style={styles.flex}>
                    <ActionButton
                      disabled={!apiKeyInput.trim()}
                      icon="key-outline"
                      kind="ghost"
                      label={t('aiSaveKey')}
                      onPress={() => { void handleSaveApiKey(); }}
                    />
                  </View>
                  {ai.hasApiKey ? (
                    <ActionButton
                      icon="trash-outline"
                      kind="danger"
                      label={t('aiClearKey')}
                      onPress={() => { void handleClearApiKey(); }}
                    />
                  ) : null}
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              <View style={styles.switchRow}>
                <View style={styles.flex}>
                  <Text style={[styles.contextTitle, { color: theme.text }]}>{t('aiIncludeContext')}</Text>
                  <Text style={[styles.contextHint, { color: theme.textMuted }]}>{t('aiIncludeContextHint')}</Text>
                </View>
                <Switch
                  onValueChange={(value) => ai.updateSettings({ includeContext: value })}
                  thumbColor="#FFFFFF"
                  trackColor={{ false: theme.border, true: theme.accent }}
                  value={ai.settings.includeContext}
                />
              </View>

              <ActionButton
                disabled={testingAI}
                icon="pulse-outline"
                label={testingAI ? t('aiTesting') : t('aiTestConnection')}
                onPress={() => { void handleTestAI(); }}
              />

              {aiStatus ? (
                <Text style={[styles.aiStatusText, { color: aiStatus.kind === 'ok' ? theme.success : theme.danger }]}>
                  {aiStatus.message}
                </Text>
              ) : null}

              <View style={[styles.aiPrivacyBox, { backgroundColor: theme.surfaceRaised }]}>
                <Ionicons color={theme.accentSoft} name="shield-checkmark-outline" size={18} />
                <Text style={[styles.aiPrivacyText, { color: theme.textSecondary }]}>{t('aiPrivacyNote')}</Text>
              </View>
            </>
          ) : null}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('appearance')} />
        <Card style={styles.preferenceCard}>
          <PreferenceLabel icon="language-outline" label={t('language')} />
          <View style={styles.choiceRow}>
            <PreferenceChoice active={language === 'es'} label={t('spanish')} onPress={() => setLanguage('es')} />
            <PreferenceChoice active={language === 'en'} label={t('english')} onPress={() => setLanguage('en')} />
          </View>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />
          <PreferenceLabel icon="contrast-outline" label={t('theme')} />
          <View style={styles.choiceRow}>
            {([
              ['system', t('themeSystem')],
              ['light', t('themeLight')],
              ['dark', t('themeDark')],
            ] as Array<[ThemePreference, string]>).map(([value, label]) => (
              <PreferenceChoice key={value} active={preference === value} label={label} onPress={() => setPreference(value)} />
            ))}
          </View>
        </Card>
      </View>

      <View style={styles.section}>
        <SectionHeader subtitle={t('dataPrivacyHint')} title={t('dataPrivacy')} />
        <Card style={styles.dangerCard} tone="danger">
          <DataAction
            disabled={busy !== null}
            busy={busy === 'reset'}
            danger
            hint={t('resetDataHint')}
            icon="warning-outline"
            label={t('resetData')}
            onPress={confirmReset}
          />
        </Card>
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.section}>
          <SectionHeader title={t('desktopShortcutsTitle')} />
          <Card style={styles.preferenceCard}>
            {[
              ['Ctrl + K', t('shortcutSearch')],
              ['Ctrl + N', t('shortcutCapture')],
              ['Ctrl + Shift + A', t('shortcutAI')],
              ['Ctrl + 1..5', t('shortcutTabs')],
              ['Esc', t('shortcutBack')],
            ].map(([keys, label]) => (
              <View key={keys} style={styles.shortcutRow}>
                <Text style={[styles.shortcutLabel, { color: theme.textSecondary }]}>{label}</Text>
                <View style={[styles.shortcutBadge, { backgroundColor: theme.surfaceRaised, borderColor: theme.border }]}>
                  <Text style={[styles.shortcutKeys, { color: theme.accentSoft }]}>{keys}</Text>
                </View>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title={t('about')} />
        <Card style={styles.aboutCard}>
          <Text style={[styles.cardTitle, { color: theme.text }]}>TaskOrg</Text>
          <Text style={[styles.version, { color: theme.textMuted }]}>{t('version')} {Constants.expoConfig?.version ?? '0.1.0'}</Text>
        </Card>
      </View>
    </Screen>
  );
}

function PreferenceLabel({ icon, label }: { icon: IconName; label: string }) {
  const theme = useAppTheme();
  return (
    <View style={styles.preferenceLabel}>
      <Ionicons color={theme.accentSoft} name={icon} size={18} />
      <Text style={[styles.preferenceLabelText, { color: theme.text }]}>{label}</Text>
    </View>
  );
}

function PreferenceChoice({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  const theme = useAppTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, { backgroundColor: active ? theme.accentSurfaceStrong : theme.surfaceRaised, borderColor: active ? theme.accent : theme.border, opacity: pressed ? 0.7 : 1 }]}
    >
      {active ? <Ionicons color={theme.accentSoft} name="checkmark-circle" size={16} /> : null}
      <Text style={[styles.choiceText, { color: active ? theme.accentSoft : theme.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  const theme = useAppTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.surface }]}>
      <Text style={[styles.statValue, { color: theme.accentSoft }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.textMuted }]}>{label}</Text>
    </View>
  );
}

function DataAction({ busy, disabled, danger = false, hint, icon, label, onPress }: { busy: boolean; disabled: boolean; danger?: boolean; hint: string; icon: IconName; label: string; onPress: () => void }) {
  const theme = useAppTheme();
  const color = danger ? theme.danger : theme.accentSoft;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.dataAction, { opacity: pressed || disabled ? 0.6 : 1 }]}>
      <View style={[styles.dataIcon, { backgroundColor: danger ? theme.dangerSurface : theme.accentSurface }]}> 
        {busy ? <ActivityIndicator color={color} size="small" /> : <Ionicons color={color} name={icon} size={21} />}
      </View>
      <View style={styles.flex}>
        <Text style={[styles.dataLabel, { color: danger ? theme.danger : theme.text }]}>{label}</Text>
        <Text style={[styles.dataHint, { color: theme.textMuted }]}>{hint}</Text>
      </View>
      <Ionicons color={theme.textMuted} name="chevron-forward" size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerIcon: { alignItems: 'center', borderRadius: 17, height: 50, justifyContent: 'center', width: 50 },
  section: { gap: 12 },
  preferenceCard: { gap: 14 },
  preferenceLabel: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  preferenceLabelText: { fontSize: 15, fontWeight: '900' },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { alignItems: 'center', borderRadius: 14, borderWidth: 1, flexDirection: 'row', gap: 5, minHeight: 44, paddingHorizontal: 13 },
  choiceText: { fontSize: 12, fontWeight: '800' },
  divider: { height: 1 },
  cardTitle: { fontSize: 16, fontWeight: '900' },
  statsCard: { gap: 13 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { borderRadius: 15, padding: 12, width: '48%' },
  statValue: { fontSize: 21, fontWeight: '900' },
  statLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  actionsCard: { paddingVertical: 5 },
  dataAction: { alignItems: 'center', flexDirection: 'row', gap: 11, minHeight: 78, paddingVertical: 11 },
  dataIcon: { alignItems: 'center', borderRadius: 15, height: 44, justifyContent: 'center', width: 44 },
  dataLabel: { fontSize: 14, fontWeight: '900' },
  dataHint: { fontSize: 11, lineHeight: 16, marginTop: 3 },
  privacyCard: { alignItems: 'center', flexDirection: 'row', gap: 11 },
  privacyText: { flex: 1, fontSize: 12, lineHeight: 18 },
  transferHint: { fontSize: 13, lineHeight: 19 },
  dangerCard: { paddingVertical: 5 },
  aboutCard: { alignItems: 'center' },
  version: { fontSize: 12, marginTop: 5 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  keyHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  keyStatus: { fontSize: 11, fontWeight: '700' },
  keyActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  contextTitle: { fontSize: 13, fontWeight: '700' },
  contextHint: { fontSize: 11, lineHeight: 16, marginTop: 2 },
  aiStatusText: { fontSize: 12, fontWeight: '700', lineHeight: 18 },
  aiPrivacyBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, borderRadius: 14, padding: 11 },
  aiPrivacyText: { flex: 1, fontSize: 11, lineHeight: 17 },
  shortcutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  shortcutLabel: { fontSize: 13, fontWeight: '600' },
  shortcutBadge: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  shortcutKeys: { fontSize: 11, fontWeight: '800' },
});
