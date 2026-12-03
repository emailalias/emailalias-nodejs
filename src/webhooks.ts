// CommonJS build: `require` exists at run time in Node. Only used on Node 18,
// where Web Crypto isn't global; browsers, edge runtimes and Node 19+ use
// globalThis.crypto.
declare const require: ((id: string) => any) | undefined;

async function subtleCrypto(): Promise<SubtleCrypto> {
  const g = globalThis as { crypto?: Crypto };
  if (g.crypto?.subtle) return g.crypto.subtle;
  if (typeof require === "function") return require("node" + ":crypto").webcrypto.subtle;
  throw new Error("Web Crypto is not available in this environment");
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Check that a rule webhook really came from EmailAlias.
 *
 * Pass the rule's webhook_secret, the X-EmailAlias-Timestamp and
 * X-EmailAlias-Signature headers, and the RAW request body (before JSON
 * parsing). Resolves to false for a wrong signature, or for a timestamp older
 * than toleranceSeconds (pass null to skip that check).
 *
 *   const ok = await verifyWebhookSignature(secret, ts, rawBody, sig);
 */
export async function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  body: string | Uint8Array,
  signature: string,
  toleranceSeconds: number | null = 300
): Promise<boolean> {
  if (toleranceSeconds !== null) {
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) {
      return false;
    }
  }
  const enc = new TextEncoder();
  const bodyBytes = typeof body === "string" ? enc.encode(body) : body;
  const prefix = enc.encode(`${timestamp}.`);
  const message = new Uint8Array(prefix.length + bodyBytes.length);
  message.set(prefix);
  message.set(bodyBytes, prefix.length);

  const subtle = await subtleCrypto();
  const key = await subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = `sha256=${toHex(await subtle.sign("HMAC", key, message))}`;
  const given = signature || "";
  // Constant-time comparison.
  let diff = expected.length ^ given.length;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
  }
  return diff === 0;
}
