# Changelog

All notable changes to TaskOrg are documented in this file.

## [1.0.0] - 2026-12-03

### Added
- **Windows Desktop App (Electron)**: runs the Expo web export inside Electron with a real local SQLite database (`%APPDATA%\TaskOrg\taskorg.db`), origin-checked IPC bridge, native dialogs, and NSIS installer packaging (`npm run build:desktop`).
- **Optional Multi-Provider AI Assistant**:
  - Supports **Google Gemini**, **OpenAI**, **Anthropic Claude**, **Ollama / LM Studio (local)**, and custom OpenAI-compatible endpoints.
  - **AI Project & Tasks Planner** (`app/ai-planner.tsx`) with natural-language input, editable preview (project metadata, columns, milestones, tasks, subtasks, tags, estimates, recurrences), iterative refinement, and single-transaction SQLite creation.
  - **AI Inbox Triage** in Inbox to classify notes into existing or new projects with individual approval.
  - **AI Subtask Breakdown** in Task Editor and **Daily Review Copilot** in Daily Review.
  - OS-encrypted API key storage (`expo-secure-store` on mobile, Electron `safeStorage` on desktop), strictly excluded from JSON backups.
- **Productivity & Planning Enhancements** (SQLite schema v5, backward-compatible with v4 backups):
  - **Subtasks / Checklists** (`task_subtasks`) with batch progress badges.
  - **Tags** (`tags`, `task_tags`) with case-insensitive deduplication and quick filtering.
  - **Estimated & Focused Time** (`estimated_minutes`, `focused_minutes`).
  - **Calendar Events** (timed or all-day events with color and notes in Calendar).
  - **Focus Mode / Pomodoro Timer** (`app/focus.tsx`) with live subtask checklist and logged minutes.
  - **Global Search & Combined Filters** (`app/search.tsx`) across tasks, subtasks, projects, and inbox.
  - **Progress & Weekly Stats** (`app/stats.tsx`) with 7-day bar chart, 7/30-day totals, streak counter, focus time, and project progress.
  - **Duplicate Project as Template** with optional date shifting.
- **Desktop Ergonomics**: global keyboard shortcuts (`Ctrl+K`, `Ctrl+N`, `Ctrl+Shift+A`, `Ctrl+1..5`, `Esc`) and adaptive wide desktop layout (`1120px` on dense screens).
- **Open-Source Readiness**: bilingual `README.md` + `README.es.md`, `docs/IA.md`, `CONTRIBUTING.md`, `SECURITY.md`, GitHub issue/PR templates, centralized color/icon palettes, and production security overrides.

## [0.5.0] - 2026-10-06

### Added
- Complete Backup & Restore section in Settings with pre-import preview (date and record counts) and strict schema validation.
- Deferred write queue (`pending-writes.ts`) ensuring project notes and daily reviews finish saving even after leaving the screen, and are flushed before backup export.
- Custom JS calendar date picker (`DateField`), iPhone Expo Go workflow (`npm run dev:iphone`), and EAS build profiles.
- Automated Node SQLite test suite for migrations, backups, and recurrence validation.

### Improved
- Simplified Home, Inbox, and Tasks screens based on heuristic UX review (`docs/UX-REVIEW.md`).

## [0.4.0] - 2026-08-11

### Added
- Recurring tasks (`DAILY`, `WEEKLY`, `MONTHLY`) with configurable interval, weekday picker, and end controls.
- *Last Review* quick-jump button in Daily Review.
- Project customization (color, icon, pinning, archiving), milestones, list view, and project notes.

## [0.2.0] - 2026-08-10

### Added
- Initial Android preview release with Inbox, Tasks (Today / Upcoming / No date), Projects Kanban board, Calendar (Agenda / Week / Month), Guided Daily Review, Archive, bilingual ES/EN copy, and dark/light themes.
