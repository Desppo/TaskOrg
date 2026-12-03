# Security Policy

## Security Model

TaskOrg is a **local-first** application with no backend server and no telemetry:

- **Planner Data**: Stored locally in SQLite (`taskorg.db`) on the user's phone or computer (`%APPDATA%\TaskOrg\taskorg.db` on Windows).
- **AI Credentials**: Stored strictly outside SQLite using OS-level encryption (`expo-secure-store` on Android/iOS, Electron `safeStorage` on Windows). Credentials are never included in exported JSON backups.
- **Desktop Isolation**: The Electron renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`. All IPC channels validate sender origin against `app://taskorg`.
- **Network Transport**: When the optional AI Assistant is enabled, endpoints must use `https://`. Plaintext `http://` is permitted only for `localhost` and private LAN addresses (`127.0.0.1`, `[::1]`, `192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) to support local models such as Ollama or LM Studio.

## Supported Versions

| Version | Supported |
| --- | --- |
| `1.x` | Yes |
| `< 1.0` | No |

## Reporting a Vulnerability

If you discover a security issue (for example in the Electron IPC bridge, secret storage, backup parser, or dependency tree), please **do not** open a public issue with exploit details.

Instead, report it privately via **GitHub Security Advisories** ("Report a vulnerability" in the repository's **Security** tab), including:
- Affected component and platform (Android, iOS, or Windows Desktop).
- Reproduction steps or proof of concept.
- Impact assessment and suggested mitigation if known.
