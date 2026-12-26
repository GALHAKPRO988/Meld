export const PEER_ID_PATTERN = /^[\w-]{4,80}$/;
export function extractPeerIdFromQr(value) {
  const content = value.trim();
  if (!content) return null;
  try {
    const peerId = new URL(content, "https://meld.local").searchParams.get("meld-peer")?.trim();
    if (peerId && PEER_ID_PATTERN.test(peerId)) return peerId;
  } catch {
    return null;
  }
  return PEER_ID_PATTERN.test(content) ? content : null;
}
export async function createPeer(idOrOptions: any, options?: any) {
  const { Peer } = await import("peerjs");
  return typeof idOrOptions === "string" ? new Peer(idOrOptions, options) : new Peer(idOrOptions);
}
