/**
 * HMAC-SHA256 signing for the Convex <-> n8n integration.
 *
 * Both directions sign the exact payload bytes plus a timestamp:
 *   signature = hex(HMAC_SHA256(secret, `${timestamp}.${payload}`))
 * Receivers verify the signature and reject stale timestamps, which
 * prevents tampering and limits replay. The shared secret lives only
 * in environment variables / n8n credentials — never in code or in
 * exported workflow JSON.
 */

const MAX_SKEW_MS = 5 * 60 * 1000;

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message),
  );
  return [...new Uint8Array(signature)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signPayload(
  secret: string,
  payload: string,
  timestamp = Date.now(),
): Promise<{ timestamp: string; signature: string }> {
  return {
    timestamp: String(timestamp),
    signature: await hmacHex(secret, `${timestamp}.${payload}`),
  };
}

export async function verifyPayload(
  secret: string,
  payload: string,
  timestampHeader: string | null,
  signatureHeader: string | null,
): Promise<boolean> {
  if (!secret || !timestampHeader || !signatureHeader) return false;
  const timestamp = Number(timestampHeader);
  if (!Number.isFinite(timestamp)) return false;
  if (Math.abs(Date.now() - timestamp) > MAX_SKEW_MS) return false;
  const expected = await hmacHex(secret, `${timestamp}.${payload}`);
  return timingSafeEqual(expected, signatureHeader.toLowerCase());
}
