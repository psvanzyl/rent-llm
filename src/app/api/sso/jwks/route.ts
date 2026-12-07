import { NextResponse } from "next/server";
import { jwks } from "@/lib/sso-provider";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(jwks(), { headers: { "cache-control": "no-store" } });
}
