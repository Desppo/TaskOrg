# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

TaskOrg is a local-first, bilingual (es/en) personal planner for Android, iOS and Windows built with Expo SDK 54, Expo Router, React Native 0.81, strict TypeScript and `expo-sqlite`. The desktop app is the Expo **web** export of the same code running inside Electron (`desktop/`). There is no backend: all data lives in a local `taskorg.db`. User-facing docs in `docs/` and script console messages are in Spanish.

## Commands

Requires Node 22.13+ (tests use the built-in `node:sqlite`).

```bash
npm ci
npm run dev:lan        # Expo on the LAN IPv4 with Metro cache cleared (scripts/start-lan.js)
npm run dev:iphone     # same, forced into Expo Go mode
npm run type-check     # tsc --noEmit (`npm run lint` is the same command; there is no ESLint)
npm test               # node --test tests/*.test.cjs
node --test tests/recurrence.test.cjs                                 # one test file
node --test --test-name-pattern="round trip" tests/*.test.cjs         # tests matching a name
npm run build          # expo export for iOS + Android + web; validates bundling only, no APK/IPA
npx expo-doctor
npm run build:apk      # local release APK into releases/ (needs Android Studio / ANDROID_HOME + JDK 17)
npm run build:web      # web export into dist/web (the desktop UI)
npm run desktop        # build:web, then open the app with Electron (opens a window; uses the real %APPDATA%\TaskOrg data)
npm run build:desktop  # NSIS installer into releases/TaskOrg-<version>-windows-setup.exe, then deletes dist/desktop
```

`TASKORG_USER_DATA_DIR=<folder>` makes the Electron app use a throwaway profile. Processes spawned from VS Code inherit `ELECTRON_RUN_AS_NODE=1`, which starts Electron as plain Node; `scripts/desktop.js` removes it, so launch through that script rather than calling `electron` directly.

CI (`.github/workflows/ci.yml`) runs: type-check → test → expo-doctor → build → `npm audit --omit=dev --audit-level=high`.

## Architecture

**Layers:** Expo Router screens (`app/`) → providers + UI components (`src/providers`, `src/components`) → AI domain (`src/ai/`) & repositories (`src/data/repositories.ts`, `src/data/productivity-repositories.ts`) → SQLite. Screens never contain SQL; they call repository functions. The path alias `@/*` maps to `src/*`.

**Startup** (`app/_layout.tsx`): `ThemeProvider` → `LanguageProvider` → `AISettingsProvider` → error boundary → `Suspense` → `SQLiteProvider` (`onInit={migrateDatabase}`) → `DataVersionProvider`. Tabs are `home`, `today` (shown as "Tasks"), `inbox`, `calendar` and `projects`. `agenda` (the daily review) is a hidden tab that `app/review.tsx` re-exports. Detail and utility screens are `app/{task,inbox,project}/[id].tsx`, `app/search.tsx`, `app/focus.tsx`, `app/stats.tsx`, `app/ai-planner.tsx`, `app/settings.tsx`, and `app/archive.tsx`.

**Repositories** are plain objects of async functions that take the `SQLiteDatabase` as their first argument (`taskRepository.listToday(db, date)`). Screens get `db` from `useSQLiteContext()`. Multi-statement mutations use `db.withExclusiveTransactionAsync`.

**Refresh model:** there is no query cache. `DataVersionProvider` exposes a `version` counter and a `refresh()` function. Screens reload their data in effects that depend on `version`, and every mutation must call `refresh()` afterwards so other screens update.

**Deferred writes** (`src/data/pending-writes.ts`): autosaved text (daily review, project notes) goes through `queueWrite(db, key, fn)`. Writes are serialized per key and keep running after the screen unmounts. `createBackup`, `restoreBackup` and `resetAllData` call `flushPendingWrites(db)` first; any new destructive or export operation must do the same.

**Schema and migrations** (`src/data/database.ts`): a `PRAGMA user_version` chain. To change the schema:
1. Add an `if (currentVersion === N)` block that runs inside a transaction and sets `user_version = N+1`.
2. Bump `DATABASE_VERSION`.
3. Update the column lists in `TABLES` in `src/data/data-management.ts`. Restore rejects unknown tables and columns, so a missing entry breaks backups.
4. Add a legacy default in `parseBackup` so older backups without the new column still import.
5. Extend `tests/data-transfer.test.cjs`.

**Data conventions:**
- The row with `GENERAL_AREA_ID` must always exist. Reset re-inserts it, and restore rejects backups that lack it.
- Deletion is a hard `DELETE`. The `deleted_at` columns are legacy (migration 2 purged them), but queries still filter `deleted_at IS NULL`.
- Archiving a task sets `status = 'ARCHIVED'`. Archiving a project sets `archived_at`.
- Calendar dates are local `YYYY-MM-DD` keys from `src/utils/date.ts` (`toDateKey`, `shiftDate`). Never derive them from `toISOString()`. Timestamps (`created_at` / `updated_at`) are ISO strings.

**Recurring tasks:** a task has at most one row in `task_recurrence_rules`. Occurrences are materialized into `task_occurrences` for a 90-day horizon by `recurrenceRepository.generateAll`, which runs when the Tasks screen (`app/(tabs)/today.tsx`) mounts.
- Regular task lists exclude recurring tasks with `id NOT IN (SELECT task_id FROM task_recurrence_rules)`. The UI shows only the latest pending occurrence on or before today and the next future one.
- Occurrence queries must keep the `t.status = 'OPEN'` join filter.
- `saveRule` deletes future uncompleted occurrences so they regenerate, and keeps completed history.
- End handling (`end_type`: `none` | `date` | `duration`) is computed and validated by `recurrenceEndDate` in `src/utils/recurrence.ts`.

**Desktop (Electron + web export):** `Platform.OS === 'web'` means the desktop app. There is no plain-browser target.
- `metro.config.js` swaps `expo-sqlite` and `expo-sqlite/kv-store` on web for `src/platform/desktop/expo-sqlite.tsx` and `kv-store.ts`. Screens keep importing from `expo-sqlite`.
- The database lives in the Electron main process (`desktop/database.cjs`, Node's built-in `node:sqlite`, file `%APPDATA%\TaskOrg\taskorg.db`). The page reaches it only through the `window.taskorgDesktop` bridge in `desktop/preload.cjs`, and `desktop/main.cjs` rejects IPC from any origin other than `app://taskorg`.
- `src/platform/desktop/sqlite-adapter.ts` serializes statements so a running `withExclusiveTransactionAsync` is never joined by other screens. Inside a transaction callback, always use the `transaction` argument: calling the outer `db` there deadlocks on desktop. `withTransactionAsync` is intentionally not implemented.
- react-native-web's `Alert.alert` is a no-op. `src/platform/alert-support.web.ts` (imported from `app/_layout.tsx`) routes it to native Electron message boxes.
- Platform splits use `.web.ts` siblings (for example `src/platform/backup-file.ts` and `backup-file.web.ts`). Any new native-only Expo module needs a web path or it will break the desktop build.
- On desktop the root layout centers the UI in a column of at most 900px.
- Packaging (`electron-builder.config.cjs`) ships only `desktop/*.cjs`, `desktop/package.json` and `dist/web`. `beforeBuild: async () => false` is required: without it electron-builder falls back to the root `node_modules` and bundles all of React Native (about 750 MB).
- Desktop AI requests run through Electron's main process (`ai:request` IPC) with OS-encrypted secrets (`desktop/secrets.cjs` using `safeStorage`), so keys never enter SQLite or backups and never return to the renderer. Global keyboard shortcuts live in `src/platform/desktop-shortcuts.web.ts`.

**AI Assistant (`src/ai/`):** optional, BYOK + local Ollama/LM Studio. Supports Gemini, OpenAI, Anthropic, Ollama, and custom OpenAI-compatible endpoints. All outputs are validated and sanitized by `src/ai/validator.ts` (using shared palettes from `src/constants/palettes.ts`), previewed in UI, and saved atomically by `src/ai/applier.ts`.

**i18n:** `src/i18n/translations.ts` defines `es` as the source of truth. `en` is typed `Record<TranslationKey, string>`, so a key missing from either language fails type-check. Use `t(key)` from `useLanguage()`. Language and theme preferences are stored in `expo-sqlite/kv-store`, not in the database tables, but they are included in backups.

## Tests run outside React Native

`tests/helpers.cjs` transpiles TypeScript on the fly with `typescript.transpileModule` and runs it in Node against an in-memory `node:sqlite` database through a minimal adapter that implements `execAsync`, `runAsync`, `getFirstAsync`, `getAllAsync` and `withExclusiveTransactionAsync`. As a result:
- Modules loaded by tests (`src/data/*`, `src/ai/*`, `src/constants/*`, `src/utils/*`) must use **relative imports**, not `@/`. Their only allowed runtime package import is `expo-crypto`, which is stubbed. Type-only imports such as `import type { SQLiteDatabase }` are fine.
- If repository code starts using another expo-sqlite method, add it to the adapter in `helpers.cjs` **and** to the desktop adapter (`src/platform/desktop/sqlite-adapter.ts` plus `desktop/database.cjs`).
- `tests/desktop-database.test.cjs` drives the real desktop host and adapter, with structured-cloned calls that mimic IPC. It also checks that backups move between the phone and desktop code paths in both directions.
- Don't verify the desktop app by automating real windows or Windows dialogs on the user's machine. Use these headless tests and leave visual checks to the user.

## Constraints

- **SDK 54 is pinned on purpose:** it is the SDK the App Store version of Expo Go supports on physical iPhones. The app must keep running in Expo Go, so don't add native modules Expo Go lacks (`@react-native-community/datetimepicker` was removed for this reason; date picking is a custom JS calendar in `src/components/date-field.tsx`).
- The `overrides` in `package.json` pin Metro to 0.83.8 and PostCSS to 8.5.23 for security fixes. Revisit them when upgrading Expo.
- `android/` and `ios/` are generated by `expo prebuild` and are gitignored. Native configuration belongs in `app.json`.
- A release version bump touches `package.json` `version`, `app.json` `expo.version`, `ios.buildNumber` and `android.versionCode`. The desktop installer takes its version from the root `package.json` through `extraMetadata`.
- `.local-archive/` is a gitignored local copy of a former monorepo. Never publish it or depend on it.
