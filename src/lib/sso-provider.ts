/**
 * Minimal OIDC provider — Broomy is the identity provider for Speakr SSO.
 *
 * Members are already signed in here (email magic link or Google). The
 * authorize step enforces the Pro gate, so Speakr only ever provisions
 * accounts for active Pro members. Speakr is a standard OIDC relying party
 * (authlib) and needs no code change — only env vars pointing at these routes.
 *
 * Signing key: RSA-2048, generated on first use, persisted next to
 * accounts.json. Authorization codes live in memory with a 60 s TTL — a
 * container restart mid-login only means the user clicks the button again.
 */
import {
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign as rsaSign,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { UserRecord } from "@/lib/accounts";
import { hasActiveSubscription } from "@/lib/subscriptions";

const KID = "broomy-sso-1";

function dataDir(): string {
  return process.env.RENT_DATA_DIR || "/app/data/accounts";
}

/* ------------------------------------------------------------------ config */

export function ssoClientId(): string {
  return process.env.SSO_CLIENT_ID || "speakr";
}

export function ssoClientSecret(): string | null {
  return process.env.SSO_CLIENT_SECRET || null;
}

export function ssoRedirectUri(): string | null {
  return process.env.SSO_REDIRECT_URI || null;
}

/** Issuer = public base + /api/sso. Built from APP_URL or the host header —
 * never from req.url, which resolves to the container's 0.0.0.0:3000 (73b99d36). */
export function ssoIssuer(req: Request): string {
  const base =
    process.env.APP_URL ||
    `https://${req.headers.get("host") || "broomy.laserraptor.eu"}`;
  return `${base.replace(/\/+$/, "")}/api/sso`;
}

/* -------------------------------------------------------------- signing key */

let cached: { privatePem: string; jwk: JsonWebKey } | null = null;

export function signingKey(): { privatePem: string; jwk: JsonWebKey } {
  if (cached) return cached;
  const keyFile = path.join(dataDir(), "sso-signing-key.pem");
  let privatePem: string;
  if (existsSync(keyFile)) {
    privatePem = readFileSync(keyFile, "utf8");
  } else {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    privatePem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    mkdirSync(path.dirname(keyFile), { recursive: true });
    writeFileSync(keyFile, privatePem, { mode: 0o600 });
  }
  const jwk = createPublicKey(privatePem).export({ format: "jwk" }) as JsonWebKey;
  cached = { privatePem, jwk };
  return cached;
}

export function jwks(): { keys: (JsonWebKey & { kid: string; use: string; alg: string })[] } {
  return { keys: [{ ...signingKey().jwk, kid: KID, use: "sig", alg: "RS256" }] };
}

/* --------------------------------------------------------------- authz codes */

type AuthCode = { userId: string; nonce?: string; exp: number };
const codes = new Map<string, AuthCode>();

export function issueCode(userId: string, nonce?: string): string {
  const now = Date.now();
  for (const [c, rec] of codes) if (rec.exp <= now) codes.delete(c);
  const code = randomBytes(32).toString("hex");
  codes.set(code, { userId, nonce, exp: now + 60_000 });
  return code;
}

/** Single-use: reading a code deletes it, so replay and double-submit fail. */
export function consumeCode(code: string): AuthCode | null {
  const rec = codes.get(code);
  codes.delete(code);
  if (!rec || rec.exp <= Date.now()) return null;
  return rec;
}

/* ---------------------------------------------------------------- id_token */

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function signIdToken(claims: Record<string, unknown>, req: Request): string {
  const { privatePem } = signingKey();
  const header = { alg: "RS256", typ: "JWT", kid: KID };
  const payload = { iss: ssoIssuer(req), ...claims };
  const data = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const signature = rsaSign("RSA-SHA256", Buffer.from(data), privatePem);
  return `${data}.${b64url(signature)}`;
}

/* -------------------------------------------------------------------- gate */

/** Speakr access = active Pro subscription. Basic and free accounts are
 * turned away at /authorize — the gate lives here, not in Speakr. */
export function speakrEligible(user: UserRecord | undefined | null): boolean {
  return Boolean(user?.subscriptionTier === "pro" && hasActiveSubscription(user));
}
