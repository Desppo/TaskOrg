import { Component, Suspense, type ErrorInfo, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { Stack, usePathname } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { DATABASE_NAME, migrateDatabase } from '@/data/database';
import '@/platform/alert-support';
import { useDesktopShortcuts } from '@/platform/desktop-shortcuts';
import { AISettingsProvider } from '@/providers/ai-provider';
import { DataVersionProvider } from '@/providers/data-version-provider';
import { LanguageProvider } from '@/providers/language-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { useAppTheme } from '@/theme/theme';

function isWideDesktopRoute(pathname: string): boolean {
  return (
    pathname.startsWith('/project') ||
    pathname.startsWith('/calendar') ||
    pathname.startsWith('/ai-planner') ||
    pathname.startsWith('/stats') ||
    pathname.startsWith('/search')
  );
}

function AppNavigation() {
  const theme = useAppTheme();
  const pathname = usePathname();
  useDesktopShortcuts();
  const wide = Platform.OS === 'web' && isWideDesktopRoute(pathname);
  const stack = <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.background } }} />;
  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      {Platform.OS === 'web' ? (
        // Desktop windows are much wider than a phone; keep comfortable reading widths, expanding on data-dense views.
        <View style={[styles.desktopFrame, { backgroundColor: theme.background }]}>
          <View style={[styles.desktopColumn, wide && styles.desktopColumnWide]}>{stack}</View>
        </View>
      ) : stack}
    </>
  );
}

function LoadingDatabase() {
  const theme = useAppTheme();
  return (
    <View style={[styles.loading, { backgroundColor: theme.background }]}>
      <ActivityIndicator color={theme.accent} size="large" />
      <Text style={[styles.loadingText, { color: theme.textMuted }]}>Preparando TaskOrg…</Text>
    </View>
  );
}

class StartupErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[TaskOrg] Startup error', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.errorScreen}>
          <Text style={styles.errorTitle}>No se pudo iniciar TaskOrg</Text>
          <Text style={styles.errorText}>{this.state.error.message}</Text>
        </View>
      );
    }

    return this.props.children;
  }
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AISettingsProvider>
          <StartupErrorBoundary>
            <Suspense fallback={<LoadingDatabase />}>
              <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDatabase} useSuspense>
                <DataVersionProvider>
                  <AppNavigation />
                </DataVersionProvider>
              </SQLiteProvider>
            </Suspense>
          </StartupErrorBoundary>
        </AISettingsProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  desktopFrame: { flex: 1, alignItems: 'center' },
  desktopColumn: { flex: 1, width: '100%', maxWidth: 900 },
  desktopColumnWide: { maxWidth: 1120 },
  loading:{ flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontSize: 15, marginTop: 14 },
  errorScreen: {
    flex: 1,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorTitle: { color: '#F9FAFB', fontSize: 20, fontWeight: '700', marginBottom: 12 },
  errorText: { color: '#FCA5A5', fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
