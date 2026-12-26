# Working on Meld

Meld is a local-first organizer. One React interface (`src/`) runs in three shells: Tauri on Windows (`src-tauri/`), Capacitor on Android and iOS, and the browser.

## Checks

Run these before finishing a change:

```bash
npm run typecheck
npm run lint
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml   # when src-tauri/ changes
```

## Rules

- Code, comments, commits and documents are in English.
- Every visible text goes through `t("English text")` from `@/lib/i18n`, with its Spanish translation in `src/lib/i18n.es.ts`. Use `{0}`, `{1}` for values, and a separate key for the singular.
- Dates and numbers use `locale` from the same module.
- Do not name a local variable `t`: it hides the translator.
- Do not translate identifiers that are saved or shared: route paths (`/tareas`), section ids (`"diario"`), AI tool names, default event ids. Changing them breaks existing data.
- Do not change the look of the app unless the task asks for it.
- Database changes need a new `this.version(n)` in `src/lib/db.ts`. New tables must also be added to `src/lib/backup.ts` and, if they sync, to `tableNames` in `src/lib/sync-p2p.ts`.
- `src/routeTree.gen.ts` is generated. Do not edit it.

## Desktop

- The interface only talks to Rust through `src/lib/desktop.ts`. `isDesktop` tells whether it is running there.
- Rust commands return errors as `message` or `message|detail`. The message is an English key of the dictionary.
- Memory matters: the goal is about 80 MB in use. Load heavy libraries with `import()`, and measure the whole process tree, WebView2 included, before and after adding one.
- The updater of published versions looks for `Meld-Setup_v<version>.exe` and its SHA-256 in the latest GitHub release. Do not rename the release files.
- `%APPDATA%\meld` holds the data of the Electron versions (1.5.0 and earlier). Never change or delete it. `src-tauri/src/old_data.rs` reads a copy of it and `src/lib/old-data.ts` imports it on the first start.

## Known debt

The sources of 1.2.0 to 1.5.0 were recovered from the published 1.5.0 build, so part of the types were lost. `@ts-expect-error types lost in the 1.5.0 recovery` marks those lines, and `noImplicitAny` is off. Add the types back when you touch that code.

Release steps are in [RELEASES.md](RELEASES.md).
