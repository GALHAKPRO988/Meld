<p align="center">
  <img src="logo.png" alt="Meld logo" width="180" />
</p>

<h1 align="center">Meld</h1>

<p align="center">
  <strong>Organize everything. No cloud, no accounts.</strong><br />
  Pages, tasks, calendar, habits and journal in a single app.<br />
  Your data lives on your device and the AI uses your own account or API key.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="AGPL v3 license" /></a>
</p>

> Meld is under active development. Installing it on a platform depends on a file for that platform being published in the releases.

## Contents

- [What you can do](#what-you-can-do)
- [Privacy and storage](#privacy-and-storage)
- [Installation and updates](#installation-and-updates)
- [Development](#development)
- [Technologies](#technologies)
- [Structure](#structure)
- [License and contact](#license-and-contact)

## What you can do

### Pages and editor

- Write in a visual editor based on Tiptap, or switch to Markdown mode.
- Use rich text, headings, lists and task lists, tables, highlighted code blocks, images, callouts, toggles and formulas.
- Type `/` and choose **Task** to create a task inside a page. It is the same task that you see in Tasks: complete it, edit it or give it a date from either place. Removing the block from the page keeps the task.
- Link pages by typing `[[`, and copy the content as Markdown.
- Organize pages with folders and tags, pin them, and set reminders on them.
- Start from the 13 built-in templates, or save any page as a reusable template.
- Attachments are stored locally with the rest of your data.

### Tasks

- Add due dates, times, priorities, subtasks, repetition, tags and folders.
- Use the Today, Upcoming, All and Completed views, and follow the progress of the day.
- Create tasks quickly with natural language, in English (`Buy bread tomorrow at 10 #home`) or Spanish (`Comprar pan mañana a las 10 #casa`).
- Completing every task planned for today triggers a small celebration.

### Calendar

- See events, reminders and dated tasks by month, week and day.
- Create events with repetition, color, tags and local reminders. Notifications depend on the permission and support of the device.

### Habits, schedules and links

- Track habits with streaks and an activity map.
- Build schedules, and decide whether the AI can read or edit each one.
- Save links with a goal date and mark them as done.

### Canvas

- Draw on boards without borders, and add post-its, texts, shapes, arrows and photos.
- Paste or drop images, zoom with the wheel or two fingers, and undo any step.
- Boards save themselves and sync with the rest of your data.

### Folders, tags and search

- Group pages and tasks in nested folders, and color them with tags.
- Search the whole app from the Search section or with **Ctrl+F**.
- Eight **Ctrl** shortcuts open the main actions. Change their keys in **Settings → Keyboard shortcuts**.

### Journal

- The journal is optional and off by default. Turning it off hides the section but never deletes your entries.
- Write one entry a day, add a mood and follow your streak.
- Lock the whole app or only the journal with a local PIN, supported biometrics and auto-lock.

### Sync between devices

- Link devices with a QR code or a link, and sync by copying, overwriting or merging.
- Data travels encrypted, directly between devices, over WebRTC. A signaling service exchanges connection metadata and STUN helps to establish the connection. Neither receives nor stores your content.
- Both devices need an Internet connection, with Meld open while they sync.

### Optional AI assistant

- Use your own key for Anthropic, OpenAI, Google or OpenRouter, sign in with ChatGPT in the Windows app, or connect to a local Ollama.
- Choose which sections the AI can see, and whether it can only read or also write.
- Open the chat on the right of any screen with **Ctrl+J** or the tab on the edge. The AI can edit the page, schedule or board you have open; close the label above the text box to stop sharing it.
- Type `@` to choose a page, schedule, board, task or event. Mentioning something lets the AI edit it, even if its section is read only.
- Everything the AI writes can be undone.

### GitHub (optional)

- Connect your account in **Settings → GitHub** with a classic personal access token that has the `repo` and `notifications` permissions. The GitHub section only appears once you connect.
- See your inbox, issues and pull requests, give them a priority and a status, and turn them into tasks.
- This section needs internet access. Priorities and statuses stay on your devices; marking a notification as read or done does change it on GitHub.

### Android widgets

- Tasks, Agenda, Calendar, Habits and Quick actions. Resize them: each one has a compact and a large layout.
- They only use Meld: no other apps, accounts or services. Open Meld once so that they can show your data.
- If the whole app is locked, the widgets hide your content.

### Phone calendar (Android)

- Import the calendars of your phone from **Settings → Your data**. Choose which ones, and merge them with the calendar of Meld or replace it. Meld only reads them.

### Trash

- Everything you delete goes to the trash, and stays there until you restore it or empty the trash.

### Language, look and backups

- The app is in English by default. Switch to Spanish in **Settings → Appearance → App language**.
- Choose the Dark, Light, Graphite or Aqua theme, and reduce animations.
- Export a JSON copy of your data, download a ZIP with your pages and entries in Markdown, or import a JSON copy.

## Privacy and storage

- **App data** is stored locally in IndexedDB. Settings, including API keys, are kept in local storage.
- **No account and no cloud storage.** Meld has no backend. P2P sync is optional; the signaling service and STUN can see connection metadata such as IP addresses, but not your content.
- **AI under your control.** Your request and the context allowed by your settings go directly from your device to the provider you choose, which processes them under its own terms.
- **API keys and the GitHub token** are not encrypted by Meld. Use keys with spending limits and do not save them on shared devices. The ChatGPT session of the Windows app is encrypted with your Windows user account.
- **Updates** query the public GitHub Releases API.
- **Fonts:** the interface requests Inter and JetBrains Mono from Google Fonts.

Export copies from time to time and keep them somewhere safe. The browser, the desktop app and the mobile app keep separate data.

## Installation and updates

### Windows

Download one of these files from [Releases](https://github.com/GALHAKPRO988/Meld/releases):

- `Meld-Setup_v<version>.exe`: installer. It does not need administrator rights.
- `Meld-Portable_v<version>.zip`: extract it and open `Meld.exe`. It uses the same data as the installed app and needs [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/), which Windows 11 already includes.

When a newer version is published, the app offers to download it, checks its SHA-256 and installs it.

#### Updating from 1.5.0 or earlier

The first time you open the new version, it brings your data and settings from the old one. The installer uninstalls the old version, but not its data. If the old version is open, close it and open Meld again.

You need to turn on biometric unlock and sign in with ChatGPT again. The old data is only read, never deleted, and stays in `%APPDATA%\meld`.

### Android and iOS

- **Android:** download `Meld-Android_v<version>.apk`. Android always asks you to confirm the installation.
- **iOS:** GitHub cannot install iOS apps. Distribution goes through the App Store or TestFlight.

## Development

### Requirements

- Node.js **20.19+** or **22.12+**, and Git.
- For the Windows app: [Rust](https://rustup.rs/) with the MSVC tools, and WebView2.
- For the Android app: Android Studio with SDK 36, and `JAVA_HOME` pointing to a JDK 21.

### Getting started

```bash
git clone https://github.com/GALHAKPRO988/Meld.git
cd Meld
npm ci
npm run dev
```

### Commands

| Command                 | Use                                                    |
| ----------------------- | ------------------------------------------------------ |
| `npm run dev`           | Starts the interface in the browser.                   |
| `npm run dev:desktop`   | Starts the Windows app in development mode.            |
| `npm run build`         | Builds the interface into `dist/`.                     |
| `npm run build:windows` | Builds the installer and the portable ZIP.             |
| `npm run build:android` | Builds the APK.                                        |
| `npm run build:ios`     | Builds the interface and copies it to the iOS project. |
| `npm test`              | Runs the tests once.                                   |
| `npm run lint`          | Runs ESLint.                                           |
| `npm run typecheck`     | Checks the types.                                      |

The Rust tests run with `cargo test --manifest-path src-tauri/Cargo.toml`. See [RELEASES.md](RELEASES.md) to publish a version.

### Building for iOS with Codemagic

The `ios-release` workflow in `codemagic.yaml` builds and signs the IPA. In Codemagic, set up Apple signing for the identifier in that file with App Store distribution, and add the certificate and provisioning profile under **Code signing identities**. Do not store certificates, profiles, passwords or private keys in the repository.

## Technologies

- **Interface:** React, TypeScript, Vite and TanStack Router.
- **Styles and motion:** Tailwind CSS v4 and Framer Motion.
- **Editor:** Tiptap / ProseMirror.
- **Local data:** Dexie on IndexedDB, and Zustand for settings.
- **AI:** Vercel AI SDK.
- **Windows:** Rust with Tauri 2 and WebView2.
- **Mobile:** Capacitor for Android and iOS.
- **Quality:** Vitest and ESLint.

## Structure

```text
src/
├── components/       # Interface, editor, chat, tasks and Liquid Glass components
├── hooks/            # Shared hooks
├── lib/
│   ├── ai/           # AI providers, tools and permissions
│   ├── backup.ts     # Export and import
│   ├── db.ts         # Local Dexie schema
│   ├── desktop.ts    # Bridge to the Rust side
│   ├── i18n.ts       # Language; Spanish texts are in i18n.es.ts
│   ├── settings.ts   # Persistent settings
│   └── updater.ts    # GitHub Releases queries
├── routes/           # TanStack routes, with Spanish URLs
└── test/             # Tests
src-tauri/            # Windows app in Rust
android/, ios/        # Capacitor projects
public/               # Icons, manifest and built-in templates
scripts/              # Release builds
```

## License and contact

Meld is distributed under the **GNU AGPL v3.0** license. See [LICENSE](LICENSE).

- Repository and versions: [github.com/GALHAKPRO988/Meld](https://github.com/GALHAKPRO988/Meld)
- Support: [soporte@seacraft2.net](mailto:soporte@seacraft2.net)
