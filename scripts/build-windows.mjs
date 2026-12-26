// Builds the Windows files of a GitHub release into release/.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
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

// Read by the oldest Electron versions. Later ones use the digest that GitHub publishes.
const installer = readFileSync(`release/${setup}`);
const sha512 = createHash("sha512").update(installer).digest("base64");
writeFileSync(
  "release/latest.yml",
  `version: ${version}
files:
  - url: ${setup}
    sha512: ${sha512}
    size: ${installer.length}
path: ${setup}
sha512: ${sha512}
releaseDate: '${new Date().toISOString()}'
`,
);
