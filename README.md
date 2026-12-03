<p align="center">
  <img src="assets/icon.png" width="128" alt="TaskOrg app icon" />
</p>

<h1 align="center">TaskOrg</h1>

<p align="center">
  <strong>Local-first, bilingual personal planner for Android, iOS, and Windows — with Kanban projects, focus timer, portable backups, and an optional AI planner.</strong>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> · <a href="README.es.md">Español</a>
</p>

<p align="center">
  <a href="https://github.com/Desppo/TaskOrg/actions/workflows/ci.yml"><img src="https://github.com/Desppo/TaskOrg/actions/workflows/ci.yml/badge.svg" alt="TaskOrg CI" /></a>
  <a href="https://expo.dev/"><img src="https://img.shields.io/badge/Expo-SDK%2054-000020?logo=expo" alt="Expo SDK 54" /></a>
  <a href="https://reactnative.dev/"><img src="https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react" alt="React Native 0.81" /></a>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Desktop-Electron-47848F?logo=electron" alt="Electron Desktop" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript" alt="TypeScript Strict" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License: MIT" /></a>
</p>

---

## Why TaskOrg?

TaskOrg is designed for people who want clarity and structure **without designing a productivity system from scratch** and **without handing their personal life to a cloud subscription**.

- **100% Local-First**: Every task, project, note, milestone, event, and review lives in a real local SQLite database (`taskorg.db`). No accounts, no backend, no analytics, no runtime cloud dependency.
- **One Codebase, Three Platforms**: Runs on **Android**, **iPhone/iPad** (including Expo Go on SDK 54 without Xcode), and **Windows Desktop** (Electron + built-in `node:sqlite`), sharing the exact same UI, migrations, and backup format.
- **Optional AI Planning on Your Terms**: Bring your own API key (**Google Gemini**, **OpenAI**, **Anthropic**, or any OpenAI-compatible provider like OpenRouter/Groq) — or run **100% locally with Ollama / LM Studio**. Every AI proposal opens in an **editable preview** before touching your database.

---

## Features

| Area | Capabilities |
| --- | --- |
| **Home & Quick Capture** | Context-aware next-step card (overdue → today → inbox → unscheduled → daily review), instant capture bar, and direct shortcuts to Focus, Stats, Search, and AI Planner. |
| **Inbox & Triage** | Frictionless capture for unsorted thoughts; organize manually into tasks/projects or run **AI Inbox Triage** to classify notes in bulk with per-item approval. |
| **Tasks, Subtasks & Tags** | Three clear sections (**Today**, **Upcoming** grouped by day, **No date**), priority levels (`0–3`), checklists (`task_subtasks`), color-coded `#tags`, estimated duration, quick filters, and collapsible completed-today list. |
| **Recurring Tasks** | `DAILY`, `WEEKLY` (selectable weekdays), and `MONTHLY` rules with interval and end controls (*Never*, *End date*, or *Duration*), materializing occurrences on a 90-day horizon without cluttering your list. |
| **Projects & Templates** | Customizable color & icon, pinning, archiving, **Kanban board**, sortable **List view**, **Milestones** with task assignment, autosaved **Project notes**, and **Duplicate as template** (clones structure with fresh open states and optional date shifting). |
| **Calendar & Events** | **Agenda**, **Week**, and **Month** views combining scheduled tasks with dedicated **timed or all-day Calendar Events** (color-coded, editable, deletable). |
| **Focus Mode (Pomodoro)** | Distraction-free timer (`15 / 25 / 45 / 60 min`) linked to any task or free session, live subtask checklist, logged `focused_minutes`, and one-tap task completion. |
| **Daily Review & Progress** | Guided 3-step daily journal (auto-filled completed & pending tasks + persistent autosaved notes + *Last review* jump) plus a **Progress & Stats** screen with 7-day activity chart, 7/30-day totals, streak counter, focus time, and per-project progress. |
| **Global Search** | Instant search across tasks, subtasks, projects, and inbox combined with filters for status, priority, schedule, project, and tag. |
| **AI Assistant (Optional)** | **AI Project & Tasks Planner** (natural language → editable preview with columns, milestones, tasks, subtasks, tags, estimates, and recurrences → iterative refinement → atomic SQLite save), **Inbox Triage**, **Task Subtask Breakdown**, and **Daily Review Copilot**. |
| **Desktop Experience** | Windows Electron app with native dialogs, OS-encrypted secret storage (`safeStorage`), adaptive wide layout (`1120px` on dense screens), and global keyboard shortcuts. |
| **Portable Backups** | Full JSON export/import with preview (date & record counts) and atomic rollback on error. Transfer data seamlessly between Android, iPhone, and Windows. |
| **Bilingual & Themed** | Full **English** and **Spanish** interface, plus **System / Light / Dark** themes. |

---

## AI Assistant & Privacy

The AI Assistant is **disabled by default** and never makes background calls. You only invoke it when you explicitly tap an AI action.

### Supported Providers
- **Google Gemini** (`gemini-2.5-flash` or any Gemini model)
- **OpenAI** (`gpt-4.1-mini`, `gpt-4o`, etc.)
- **Anthropic Claude** (`claude-sonnet-4-20250514`, etc.)
- **Ollama / LM Studio (Local)** (`http://localhost:11434/v1` on Windows, or your PC's LAN IP from your phone)
- **OpenAI-Compatible** (OpenRouter, Groq, Together, custom HTTPS endpoints)

### Security Guarantees
- **Encrypted Credential Storage**: API keys are stored via `expo-secure-store` on Android/iOS and Electron's OS-backed `safeStorage` (`%APPDATA%\TaskOrg\secrets.json`) on Windows.
- **Renderer Isolation on Desktop**: Electron performs AI requests inside the main process (`desktop/main.cjs`), so stored keys are never exposed back to the UI renderer and requests are not blocked by browser CORS.
- **Excluded from Backups**: Credentials are never written to `taskorg.db` and are never included in exported JSON backups.
- **Strict Transport Validation**: Endpoints must use `https://` — plaintext `http://` is restricted strictly to `localhost` and private LAN addresses for local models.
- **Atomic Writes with Human Approval**: AI JSON outputs are strictly validated and sanitized (valid colors, icons, dates, priorities, recurrences, and safety limits), displayed in an editable preview, and committed in a single SQLite transaction only when you confirm.

For setup instructions and example prompts (Spanish), see [docs/IA.md](docs/IA.md).

---

## Architecture

```mermaid
flowchart TD
    UI["Expo Router Screens (app/)<br/>Home · Tasks · Inbox · Calendar · Projects · Search · Focus · Stats · AI Planner"]
    Providers["React Providers (src/providers/)<br/>Theme · Language · AISettings · DataVersion"]
    AI["AI Domain Layer (src/ai/)<br/>Providers · Prompts · Strict Validator · Atomic Applier"]
    Repos["Typed Repositories & Backups (src/data/)<br/>SQLite Migrations v1..v5 · Deferred Writes · JSON Backup/Restore"]
    Platform["Platform Adapters (src/platform/)<br/>Backup Files · Alerts · Secure Storage · AI Transport · Shortcuts"]
    Mobile["Android & iOS (Expo Go SDK 54)<br/>expo-sqlite · expo-secure-store · fetch"]
    Desktop["Windows Desktop (Electron)<br/>Origin-checked IPC · node:sqlite · safeStorage · net.fetch"]

    UI --> Providers
    UI --> AI
    UI --> Repos
    AI --> Repos
    AI --> Platform
    Repos --> Mobile
    Repos --> Desktop
    Platform --> Mobile
    Platform --> Desktop
```

### Repository Structure

| Path | Responsibility |
| --- | --- |
| `app/` | Expo Router screens, tabs (`home`, `today`, `inbox`, `calendar`, `projects`, hidden `agenda`), detail routes (`task/[id]`, `project/[id]`, `inbox/[id]`), and feature views (`ai-planner`, `search`, `focus`, `stats`, `settings`, `archive`, `review`) |
| `src/ai/` | Multi-provider HTTP specs, bilingual prompt builders, strict JSON validator/sanitizer, and atomic SQLite plan applier |
| `src/components/` | Reusable visual primitives (`Screen`, `Card`, `ActionButton`, `AppInput`, custom JS `DateField`, `TaskFormFields`, `ProgressBar`) |
| `src/constants/` | Shared color and icon palettes (pure TypeScript, reusable across UI and AI validation) |
| `src/data/` | SQLite schema & transactional migrations (`database.ts`), repositories (`repositories.ts`, `productivity-repositories.ts`), deferred write queue (`pending-writes.ts`), and JSON backup/restore (`data-management.ts`) |
| `src/i18n/` | Strongly typed Spanish (`es`) and English (`en`) translation dictionary |
| `src/platform/` | Platform splits (`.ts` vs `.web.ts`) for desktop SQLite adapter, native dialogs, backup file I/O, encrypted secrets, AI HTTP transport, and keyboard shortcuts |
| `src/providers/` | Language, theme, AI settings, and data-version refresh providers |
| `src/theme/` | Light and dark design tokens |
| `src/utils/` | Local `YYYY-MM-DD` date arithmetic, recurrence end-date logic, and tab-bar layout helpers |
| `desktop/` | Electron main process (`main.cjs`), preload bridge (`preload.cjs`), SQLite host (`database.cjs`), and `safeStorage` wrapper (`secrets.cjs`) |
| `scripts/` | LAN dev launcher (`start-lan.js`), local Android APK builder (`build-android-local.js`), and Electron runner/packager (`desktop.js`, `build-desktop.js`) |
| `tests/` | Real `node:sqlite` test suite covering migrations, backups, recurrence, productivity features, desktop IPC host, and AI planning |

---

## Getting Started

### Prerequisites
- **Node.js 22.13+** (required for built-in `node:sqlite` in tests and the Electron host)
- **npm 9+**
- **Expo Go (SDK 54)** on Android or iPhone for instant mobile testing

```bash
git clone https://github.com/Desppo/TaskOrg.git
cd TaskOrg
npm ci
```

### Run on Android / iPhone (Expo Go)

Connect your phone and computer to the same Wi-Fi network:

```bash
npm run dev:lan      # Auto-detects LAN IPv4 and clears Metro cache
npm run dev:iphone   # Same, forced into Expo Go mode for physical iPhones
```

Scan the QR code with Expo Go (Android) or the iPhone Camera app. See [docs/IPHONE.md](docs/IPHONE.md) for iPhone setup and troubleshooting (Spanish).

### Run & Package on Windows Desktop (Electron)

```bash
npm run desktop        # Exports dist/web and launches the Electron desktop app
npm run build:desktop  # Builds releases/TaskOrg-<version>-windows-setup.exe
```

- Desktop data is stored in `%APPDATA%\TaskOrg\taskorg.db`.
- Set `TASKORG_USER_DATA_DIR=<folder>` to launch with an isolated profile for testing.
- See [docs/ESCRITORIO.md](docs/ESCRITORIO.md) for installation and mobile ↔ PC transfer instructions (Spanish).

### Desktop Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + K` | Open Global Search |
| `Ctrl + N` | Open Inbox / Quick Capture |
| `Ctrl + Shift + A` | Open AI Planner |
| `Ctrl + 1` … `Ctrl + 5` | Switch tabs (Home, Tasks, Inbox, Calendar, Projects) |
| `Esc` | Go back |

### Native Mobile Builds (Optional)

```bash
# Android (local preview APK with Android Studio / JDK 17)
npm run build:apk

# Cloud builds via Expo Application Services (EAS)
npm run build:apk:cloud       # Android internal preview
npm run build:aab             # Google Play bundle
npm run build:ios:simulator   # iOS simulator build
npm run build:ios:preview     # Signed preview for registered iPhone
npm run build:ipa             # TestFlight / App Store IPA
```

---

## Quality Checks & Testing

TaskOrg runs fast, real SQLite tests directly in Node without needing an emulator:

```bash
npm run type-check                        # Strict TypeScript verification
npm test                                  # 34 real SQLite & AI unit tests
npx expo-doctor                           # Expo SDK 54 project health checks
npm run build                             # Export iOS, Android & web JS bundles
npm audit --omit=dev --audit-level=high   # Production dependency security audit
```

GitHub Actions (`.github/workflows/ci.yml`) runs this entire pipeline automatically on every push and pull request to `main`.

> **Why Expo SDK 54?** SDK 54 is intentionally pinned because it matches the App Store version of Expo Go for physical iPhones without requiring macOS or an Apple Developer account. The `overrides` block in `package.json` applies security patches for transitive dependencies while preserving full SDK 54 compatibility.

---

## Backups & Data Ownership

Your data belongs strictly to you:

1. Go to **Settings → Backup → Export all my data**.
2. Save the generated `taskorg-backup-….json` file outside the app (cloud drive, USB, local folder).
3. To restore or migrate to another device (Android ↔ iPhone ↔ Windows), use **Settings → Import backup**. TaskOrg previews the export date and record counts before atomically replacing local data.

See [docs/BACKUPS.md](docs/BACKUPS.md) for full recovery and upgrade instructions.

---

## Documentation

- [Español README](README.es.md)
- [AI Assistant Guide (ES)](docs/IA.md)
- [Windows Desktop Guide (ES)](docs/ESCRITORIO.md)
- [iPhone Setup Guide (ES)](docs/IPHONE.md)
- [Backups & Transfers Guide (ES)](docs/BACKUPS.md)
- [UX Review Notes (ES)](docs/UX-REVIEW.md)
- [Changelog](CHANGELOG.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

---

## Contributing & License

Contributions, bug reports, and feature ideas are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

Released under the [MIT License](LICENSE).
