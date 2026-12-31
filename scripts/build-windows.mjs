// Builds the Windows files of a GitHub release into release/ folder.
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import JSZip from "jszip";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const output = "src-tauri/target/release";
const setup = `Meld-Setup_v${version}.exe`;

execSync("npx tauri build", { stdio: "inherit" });
mkdirSync("release", { recursive: true });
copyFileSync(`${output}/bundle/nsis/Meld_${version}_x64-setup.exe`, `release/${setup}`);

const zip = new JSZip();
zip.file("Meld.exe", readFileSync(`${output}/Meld.exe`));
writeFileSync(
  `release/Meld-Portable_v${version}.zip`,
  await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }),
);
