# Publishing a release

1. Set `version` in `package.json`. The Windows app, the installer and the APK read it from there.
2. Update the notes in `public/changelog/latest.md`.
3. Build the files into `release/`:

   ```powershell
   npm run build:windows
   npm run build:android
   ```

   The APK needs `JAVA_HOME` to point to a JDK 21. Newer versions do not work with this Gradle.

4. Create a GitHub release with the tag `v<version>` and upload these files without renaming them:

   | File                           | Use                                                             |
   | ------------------------------ | --------------------------------------------------------------- |
   | `Meld-Setup_v<version>.exe`    | Installer. The updater of the app downloads this one.           |
   | `Meld-Portable_v<version>.zip` | Portable app.                                                   |
   | `Meld-Android_v<version>.apk`  | Android app.                                                    |
   | `latest.yml`                   | Only for old Electron versions that still use electron-updater. |

5. Paste the notes in the release. The app shows them as the changelog.

## How the updater works

The app reads the latest public release of `GALHAKPRO988/Meld`. If its version is higher, the app downloads `Meld-Setup_v<version>.exe`, compares its SHA-256 with the digest that GitHub publishes, runs the installer silently and opens again. Drafts and pre-releases are ignored.

On Android the app downloads the APK and the user confirms the installation. The APK is signed with the debug key of the computer that builds it (`~/.android/debug.keystore`). Keep a copy of that file: an APK signed with another key cannot update an installed app.

iOS cannot install files from GitHub. It needs the App Store or TestFlight.
