# Contributing to TaskOrg

Thank you for your interest in contributing to TaskOrg!

## Local Setup

Requirements: **Node.js 22.13+** and **npm 9+**.

```bash
git clone https://github.com/Desppo/TaskOrg.git
cd TaskOrg
npm ci
```

## Architecture Principles

1. **Local-First & Zero Required Cloud**: TaskOrg must remain fully functional offline with no account or backend required. Any optional network feature (such as the AI Assistant) must be opt-in and never leak credentials into `taskorg.db` or JSON backups.
2. **Expo Go SDK 54 Compatibility**: Keep the app runnable in Expo Go on physical iPhones and Android devices. Do not add native modules that Expo Go SDK 54 lacks without a clear JS fallback.
3. **Cross-Platform Parity**: Every feature must work on Android, iOS, and Windows Desktop (Electron). Use `.ts` / `.web.ts` platform splits in `src/platform/` when platform behavior differs.
4. **No SQL in Screens**: Screens in `app/` call typed repositories in `src/data/` and trigger `useDataVersion().refresh()` after mutations.
5. **Transaction Safety on Desktop**: Inside `db.withExclusiveTransactionAsync(async (tx) => ...)`, always use `tx`, never the outer `db` handle (calling outer `db` deadlocks on desktop's serialized adapter).

## Schema Migration Checklist

If your change modifies SQLite tables or columns:

1. Add a transactional `if (currentVersion === N)` block in `src/data/database.ts` and bump `DATABASE_VERSION`.
2. Update `TABLES` (in foreign-key insertion order) and legacy defaults in `src/data/data-management.ts`.
3. Add or update round-trip and legacy-import tests in `tests/data-transfer.test.cjs` and `tests/desktop-database.test.cjs`.

## Test Runner Rules

Tests in `tests/*.test.cjs` run directly in Node using built-in `node:sqlite` via `tests/helpers.cjs`:
- Modules loaded by tests (`src/data/*`, `src/ai/*`, `src/utils/*`, `src/constants/*`) must use **relative imports** (not `@/`) and avoid React Native runtime imports (`expo-crypto` is stubbed automatically).

## Before Opening a Pull Request

Run all checks and ensure they pass:

```bash
npm run type-check
npm test
npx expo-doctor
npm run build
npm audit --omit=dev --audit-level=high
```

Also ensure:
- Both Spanish (`es`) and English (`en`) translations are updated in `src/i18n/translations.ts`.
- Commits follow clear Conventional Commits style (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
