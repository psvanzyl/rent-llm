/**
 * OIDC token endpoint. Exchanges a single-use authorization code for an
 * RS256-signed id_token. Client auth = client_secret_post with the shared
 * secret (SSO_CLIENT_SECRET — set here in Coolify and in Speakr's .env).
 *
 * email_verified is always true: Broomy emails are ownership-verified by
 * magic link, and Speakr refuses SSO logins without that claim by default.
 */
import { NextResponse } from "next/server";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { getUser } from "@/lib/accounts";
import {
  consumeCode,
  signIdToken,
  ssoClientId,
  ssoClientSecret,
  ssoRedirectUri,
} from "@/lib/sso-provider";

export const dynamic = "force-dynamic";

/** authlib clients may send client auth as HTTP Basic instead of form fields. */
function basicAuthClient(req: Request): { id: string; secret: string } | null {
  const h = req.headers.get("authorization");
  if (!h || !h.toLowerCase().startsWith("basic ")) return null;
  try {
    const decoded = Buffer.from(h.slice(6).trim(), "base64").toString("utf8");
    const i = decoded.indexOf(":");
    if (i < 0) return null;
    return { id: decoded.slice(0, i), secret: decoded.slice(i + 1) };
  } catch {
    return null;
  }
}

function secretEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function POST(req: Request) {
  const fail = (error: string, status = 400) =>
    NextResponse.json({ error }, { status, headers: { "cache-control": "no-store" } });

  const secret = ssoClientSecret();
  if (!secret) return fail("server_error", 503); // provider not configured

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(await req.text());
  } catch {
    params = new URLSearchParams();
  }

  const grant = params.get("grant_type");
  const basic = basicAuthClient(req);
  const clientId = basic?.id || params.get("client_id") || "";
  const clientSecret = basic?.secret || params.get("client_secret") || "";
  const code = params.get("code") || "";
  const redirectUri = params.get("redirect_uri") || "";

  if (grant !== "authorization_code") return fail("unsupported_grant_type");
  if (clientId !== ssoClientId() || !secretEquals(clientSecret, secret)) {
    return fail("invalid_client", 401);
  }
  const expectedRedirect = ssoRedirectUri();
  if (!expectedRedirect || redirectUri !== expectedRedirect) {
    return fail("invalid_grant");
  }
  if (!code) return fail("invalid_grant");

  const rec = consumeCode(code);
  if (!rec) return fail("invalid_grant"); // unknown, expired, or already used

  const user = await getUser(rec.userId);
  if (!user) return fail("invalid_grant");

  const now = Math.floor(Date.now() / 1000);
  const localPart = (user.email || "").split("@")[0] || user.id;
  const idToken = signIdToken(
    {
      sub: user.id,
      aud: clientId,
      iat: now,
      exp: now + 300,
      ...(rec.nonce ? { nonce: rec.nonce } : {}),
      email: user.email,
      email_verified: true,
      name: user.name || localPart,
      preferred_username: localPart,
    },
    req,
  );

  return NextResponse.json(
    {
      access_token: randomBytes(24).toString("hex"),
      token_type: "Bearer",
      expires_in: 300,
      id_token: idToken,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
