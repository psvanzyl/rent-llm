/**
 * OIDC authorization endpoint — the gate.
 *
 * Requires a signed-in Broomy session with an active Pro subscription.
 * Anonymous visitors get the login page; non-Pro accounts get a plain
 * "Pro required" page. Redirects are built from APP_URL / host header,
 * never from req.url (container 0.0.0.0:3000, see 73b99d36).
 */
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import {
  issueCode,
  speakrEligible,
  ssoClientId,
  ssoRedirectUri,
} from "@/lib/sso-provider";

export const dynamic = "force-dynamic";

function appBase(req: Request): string {
  return (
    process.env.APP_URL ||
    `https://${req.headers.get("host") || "broomy.laserraptor.eu"}`
  );
}

function errorPage(req: Request, title: string, message: string): NextResponse {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} — Broomy</title></head>
<body style="font-family:system-ui,sans-serif;background:#fff;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">
<div style="max-width:26rem;padding:2rem">
<h1 style="font-size:1.25rem;margin:0 0 .5rem">${title}</h1>
<p style="color:#475569;margin:0 0 1rem">${message}</p>
<a href="${appBase(req)}/dashboard" style="color:#b45309;font-weight:600">Back to dashboard →</a>
</div></body></html>`;
  return new NextResponse(html, {
    status: 403,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const clientId = url.searchParams.get("client_id");
  const redirectUri = url.searchParams.get("redirect_uri");
  const state = url.searchParams.get("state");
  const nonce = url.searchParams.get("nonce") || undefined;

  if (url.searchParams.get("response_type") !== "code") {
    return new NextResponse("unsupported_response_type", { status: 400 });
  }
  if (!clientId || clientId !== ssoClientId()) {
    return new NextResponse("unauthorized_client", { status: 400 });
  }
  const expectedRedirect = ssoRedirectUri();
  if (!expectedRedirect || redirectUri !== expectedRedirect) {
    return new NextResponse("invalid redirect_uri", { status: 400 });
  }

  const user = await currentUser(req);
  if (!user) {
    return NextResponse.redirect(`${appBase(req)}/login`);
  }
  if (!speakrEligible(user)) {
    return errorPage(
      req,
      "Pro plan required",
      "Speakr transcription is included with the Broomy Pro plan. Subscribe on your dashboard, then try again.",
    );
  }

  const code = issueCode(user.id, nonce);
  const target = new URL(redirectUri);
  target.searchParams.set("code", code);
  if (state) target.searchParams.set("state", state);
  return NextResponse.redirect(target.toString());
}
