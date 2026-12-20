import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getConnectorAdapter } from "@/connectors/registry";
import type { ConnectorId } from "@/connectors/interface";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { encryptConnectorSecret } from "@/lib/security/envelope-crypto";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

/**
 * OAuth 2.0 Callback handler: validates CSRF state cookie, exchanges code for read-only token,
 * encrypts credentials using AES-256-GCM Envelope Encryption, and stores them server-side only.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ connector: string }> },
) {
  const { connector } = await context.params;
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get(`hassil_oauth_state_${connector}`)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(`${origin}/integrations?error=oauth_state_mismatch`);
  }

  const auth = await requireOrgContext("integrations:manage");
  if (!auth.ok) {
    return NextResponse.redirect(`${origin}/login?next=/integrations`);
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.redirect(`${origin}/integrations?error=missing_secret_key`);
  }

  const adapter = getConnectorAdapter(connector as ConnectorId);
  if (!adapter?.exchangeCode) {
    return NextResponse.redirect(`${origin}/integrations?error=unsupported_connector`);
  }

  try {
    const redirectUri = `${origin}/api/integrations/${connector}/callback`;
    const tokens = await adapter.exchangeCode(code, redirectUri);
    const encrypted = encryptConnectorSecret(tokens);

    const admin = createAdminClient();
    const { data: connection, error: connErr } = await admin
      .from("connections")
      .insert({
        org_id: auth.ctx.orgId,
        connector_id: connector,
        display_name: connector === "zoho_sa" ? "Zoho Books (SA)" : connector,
        status: "connected",
        created_by: auth.ctx.userId,
      })
      .select("id")
      .single();

    if (connErr || !connection) {
      return NextResponse.redirect(`${origin}/integrations?error=connection_save_failed`);
    }

    await admin.from("connection_credentials").upsert({
      connection_id: connection.id,
      org_id: auth.ctx.orgId,
      encrypted_blob: encrypted.encryptedBlob,
      wrapped_dek: encrypted.wrappedDek,
      key_version: encrypted.keyVersion,
    });

    await logAuditEvent(auth.ctx, {
      action: "connection.oauth_connected",
      entityType: "connections",
      entityId: connection.id,
      after: { connector_id: connector, status: "connected" },
    });

    const response = NextResponse.redirect(`${origin}/integrations?connected=${connector}`);
    response.cookies.delete(`hassil_oauth_state_${connector}`);
    return response;
  } catch {
    return NextResponse.redirect(`${origin}/integrations?error=oauth_exchange_failed`);
  }
}
