import packageJson from "../../package.json";
import { t } from "@/lib/i18n";
export const UPDATE_REPO = "GALHAKPRO988/Meld";
export const APP_VERSION = packageJson.version;
export const UPDATE_AVAILABLE_EVENT = "meld:update-available";
export type Platform = "android" | "ios" | "windows" | "mac" | "linux" | "other";
export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

/** Compares "v1.2.3" style versions; >0 when a is newer. */
export function compareVersions(a: string, b: string): number {
  const pa = a
    .replace(/^v/i, "")
    .split(/[.-]/)
    .map((n) => parseInt(n, 10) || 0);
  const pb = b
    .replace(/^v/i, "")
    .split(/[.-]/)
    .map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
export function detectPlatform(ua: string, touchPoints = 0): Platform {
  if (/android/i.test(ua)) return "android";
  if (
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && (/Mobile/i.test(ua) || touchPoints > 1))
  )
    return "ios";
  if (/windows/i.test(ua)) return "windows";
  if (/mac os|macintosh/i.test(ua) && !/iphone|ipad/i.test(ua)) return "mac";
  if (/linux/i.test(ua)) return "linux";
  return "other";
}
const PATTERNS: Record<Platform, RegExp[]> = {
  android: [/\.apk$/i],
  ios: [],
  windows: [/\.exe$/i, /\.msi$/i],
  mac: [/\.dmg$/i, /\.pkg$/i],
  linux: [/\.AppImage$/i, /\.deb$/i, /\.rpm$/i],
  other: [],
};

/** Picks the installer for the user's device, in order of preference. */
export function pickAsset(assets: ReleaseAsset[], platform: Platform): ReleaseAsset | undefined {
  for (const re of PATTERNS[platform]) {
    const a = assets.find((x) => re.test(x.name));
    if (a) return a;
  }
}
export interface UpdateInfo {
  version: string;
  url: string;
  pageUrl: string;
  platform: Platform;
}
export async function checkForUpdate(force = false): Promise<UpdateInfo | null> {
  const rel = await fetchLatestRelease(undefined, force ? "no-store" : "default");
  if (compareVersions(rel.tagName, APP_VERSION) <= 0) return null;
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
  const asset = pickAsset(rel.assets, platform);
  return {
    version: rel.tagName,
    url: asset?.browser_download_url ?? rel.htmlUrl,
    pageUrl: rel.htmlUrl,
    platform,
  };
}
export async function fetchLatestRelease(signal, cache = "no-store") {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15e3);
  const combined = signal ? new AbortController() : controller;
  if (signal)
    signal.addEventListener("abort", () => combined.abort(), {
      once: true,
    });
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Meld-Updater",
      },
      // @ts-expect-error types lost in the 1.5.0 recovery
      cache,
      signal: combined.signal,
    });
  } catch (error) {
    if (combined.signal.aborted) throw new Error(t("The update check timed out."));
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
  if (!res.ok) throw new Error(t("Could not load the release notes ({0})", res.status));
  const value = await res.json();
  if (
    !value ||
    typeof value !== "object" ||
    typeof Reflect.get(value, "tag_name") !== "string" ||
    typeof Reflect.get(value, "html_url") !== "string"
  )
    throw new Error(t("GitHub returned invalid release information."));
  const tagName = Reflect.get(value, "tag_name");
  const body = Reflect.get(value, "body");
  const name = Reflect.get(value, "name");
  const publishedAt = Reflect.get(value, "published_at");
  const assets = Reflect.get(value, "assets");
  const releaseAssets = Array.isArray(assets)
    ? assets.filter((asset) =>
        Boolean(
          asset &&
          typeof asset === "object" &&
          typeof Reflect.get(asset, "name") === "string" &&
          typeof Reflect.get(asset, "browser_download_url") === "string",
        ),
      )
    : [];
  const validPublishedAt =
    typeof publishedAt === "string" && Number.isFinite(Date.parse(publishedAt))
      ? publishedAt
      : null;
  return {
    tagName,
    name: typeof name === "string" && name.trim() ? name : `Meld ${tagName}`,
    body: typeof body === "string" ? body : "",
    htmlUrl: Reflect.get(value, "html_url"),
    publishedAt: validPublishedAt,
    assets: releaseAssets,
  };
}
