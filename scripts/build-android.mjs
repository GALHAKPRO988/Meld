// Builds the Android APK of a GitHub release into release/ folder. JAVA_HOME must point to a JDK 21 or else it won't work.
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const env = { ...process.env };
if (!env.ANDROID_HOME && env.LOCALAPPDATA) env.ANDROID_HOME = `${env.LOCALAPPDATA}/Android/Sdk`;
const run = (command, cwd) => execSync(command, { cwd, env, stdio: "inherit" });

run("npm run build");
run("npx cap sync android");
// Published APKs have always used the debug key. Another key would block updates!
run(
  process.platform === "win32" ? ".\\gradlew.bat assembleDebug" : "./gradlew assembleDebug",
  "android",
);
mkdirSync("release", { recursive: true });
copyFileSync(
  "android/app/build/outputs/apk/debug/app-debug.apk",
  `release/Meld-Android_v${version}.apk`,
);
