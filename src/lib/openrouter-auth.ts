import { t } from "@/lib/i18n";
export const VERIFIER_STORAGE_KEY = "meld_or_code_verifier";
export function generateCodeVerifier() {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function generateCodeChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  let binary = "";
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export async function startOpenRouterAuth() {
  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  sessionStorage.setItem(VERIFIER_STORAGE_KEY, verifier);
  const callbackUrl = `${window.location.origin}/ajustes`;
  const authorizationUrl = new URL("https://openrouter.ai/auth");
  authorizationUrl.searchParams.set("callback_url", callbackUrl);
  authorizationUrl.searchParams.set("code_challenge", challenge);
  authorizationUrl.searchParams.set("code_challenge_method", "S256");
  window.location.assign(authorizationUrl.toString());
}
export async function exchangeCodeForApiKey(code) {
  const verifier = sessionStorage.getItem(VERIFIER_STORAGE_KEY);
  if (!verifier)
    throw new Error(t("The authorization session was not found. Connect OpenRouter again."));
  sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
  try {
    const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        code,
        code_verifier: verifier,
        code_challenge_method: "S256",
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      const message =
        typeof data === "object" && data !== null && "error" in data
          ? typeof data.error === "string"
            ? data.error
            : t("OpenRouter rejected the authorization.")
          : t("OpenRouter rejected the authorization.");
      throw new Error(message);
    }
    if (
      typeof data !== "object" ||
      data === null ||
      !("key" in data) ||
      typeof data.key !== "string"
    )
      throw new Error(t("OpenRouter did not return a valid API key."));
    return data.key;
  } finally {
    sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
  }
}
