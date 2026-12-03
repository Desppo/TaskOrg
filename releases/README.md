# Releases

Generated APK, AAB, IPA, iOS simulator and desktop installer files are excluded from version control.

## Desktop

`npm run build:desktop` writes `TaskOrg-<version>-windows-setup.exe` here and prints its SHA-256. The installer is unsigned, so Windows SmartScreen asks for confirmation on first run. Installing a new version over an existing one keeps the data in `%APPDATA%\TaskOrg`. See the [desktop guide](../docs/ESCRITORIO.md) (Spanish).

## Version 1.0.0

`TaskOrg-1.0.0-android-preview.apk` and `TaskOrg-1.0.0-windows-setup.exe` include the full SQLite v5 schema (subtasks, tags, calendar events, estimated/focused time), Focus Mode, Global Search, Weekly Stats, Project Templates, Desktop Keyboard Shortcuts, and the optional Multi-Provider AI Assistant (Gemini, OpenAI, Anthropic, Ollama local). Android version code is 6 and iOS build number is 6; the application ID remains `com.taskorg.mobile`.

Export your data from the installed version before updating and save the JSON outside TaskOrg. Install the new release over the existing app without uninstalling it. Backups from 0.5.0 remain fully compatible. See [docs/BACKUPS.md](../docs/BACKUPS.md) and [docs/IA.md](../docs/IA.md).

## Build

Build a directly installable preview APK with:

```powershell
npm run build:apk
```

The file is written to `releases/TaskOrg-<version>-android-preview.apk`. Local previews use Android's debug signing key and must not be uploaded to Google Play. After signing in to Expo/EAS, use `npm run build:aab` for a production store bundle and increment `expo.version` plus `expo.android.versionCode` for each release.

For iPhone testing without publishing, use `npm run dev:iphone` and Expo Go; see [the setup guide](../docs/IPHONE.md). For optional native iOS builds, use `npm run build:ios:simulator`, `npm run build:ios:preview` or `npm run build:ipa`. Device builds need Apple Developer signing; increase `expo.ios.buildNumber` for each store upload. EAS provides the download URL after a build completes.
