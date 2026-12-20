import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getConnectorAdapter } from "@/connectors/registry";
import type { ConnectorId } from "@/connectors/interface";
import { requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgQuota } from "@/lib/security/entitlements";

/** Initiates an official read-only OAuth 2.0 flow for a supported connector. */
export async function GET(
  request: Request,
  context: { params: Promise<{ connector: string }> },
) {
  const auth = await requireOrgContext("integrations:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const quota = await checkOrgQuota(auth.ctx, "connections", 1);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  const { connector } = await context.params;
  const adapter = getConnectorAdapter(connector as ConnectorId);
  if (!adapter) {
    return NextResponse.json({ error: "هذا الموصل غير متاح حالياً" }, { status: 404 });
  }

  if (connector === "zoho_sa" && !process.env.ZOHO_SA_CLIENT_ID) {
    return NextResponse.json(
      { error: "مفاتيح OAuth لـ Zoho SA (ZOHO_SA_CLIENT_ID) غير مضافة في .env.local بعد" },
      { status: 503 },
    );
  }

  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/integrations/${connector}/callback`;
  const state = crypto.randomBytes(16).toString("hex");
  const url = adapter.authorizeUrl?.(state, redirectUri);

  if (!url) {
    return NextResponse.json(
      { error: "هذا الموصل يعتمد على مفتاح API للقراءة فقط عبر الإعدادات" },
      { status: 400 },
    );
  }

  const response = NextResponse.redirect(url);
  response.cookies.set(`hassil_oauth_state_${connector}`, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });
  return response;
}
