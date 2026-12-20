import { NextResponse } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { decryptConnectorSecret } from "@/lib/security/envelope-crypto";
import { getConnectorAdapter } from "@/connectors/registry";
import type { ConnectorId } from "@/connectors/interface";

/**
 * Periodic Cron Worker: Checks connected accounting adapters and flags stale auth (>48h).
 * Secured via CRON_SECRET bearer token.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY not configured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const { data: connections } = await admin
    .from("connections")
    .select("*")
    .eq("status", "connected");

  const results: Array<{ id: string; connector: string; status: string }> = [];

  for (const conn of connections ?? []) {
    const adapter = getConnectorAdapter(conn.connector_id as ConnectorId);
    if (!adapter) continue;

    const { data: cred } = await admin
      .from("connection_credentials")
      .select("encrypted_blob, wrapped_dek, key_version")
      .eq("connection_id", conn.id)
      .maybeSingle();

    if (!cred) {
      results.push({ id: conn.id, connector: conn.connector_id, status: "missing_credentials" });
      continue;
    }

    const { data: run } = await admin
      .from("sync_runs")
      .insert({
        org_id: conn.org_id,
        connection_id: conn.id,
        mode: "incremental",
        status: "running",
      })
      .select("id")
      .single();

    try {
      const decrypted = decryptConnectorSecret<Record<string, unknown>>({
        encryptedBlob: cred.encrypted_blob,
        wrappedDek: cred.wrapped_dek,
        keyVersion: cred.key_version,
      });

      const invPage = await adapter.listInvoices(decrypted, {
        since: conn.last_sync_at ?? undefined,
      });

      await admin
        .from("connections")
        .update({
          last_sync_at: new Date().toISOString(),
          last_sync_status: "succeeded",
          consecutive_failures: 0,
          auth_failed_since: null,
        })
        .eq("id", conn.id);

      if (run?.id) {
        await admin
          .from("sync_runs")
          .update({
            status: "succeeded",
            records_processed: invPage.items.length,
            finished_at: new Date().toISOString(),
          })
          .eq("id", run.id);
      }

      results.push({ id: conn.id, connector: conn.connector_id, status: "succeeded" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync failed";
      await admin
        .from("connections")
        .update({
          status: "auth_error",
          last_sync_status: "failed",
          consecutive_failures: conn.consecutive_failures + 1,
          auth_failed_since: conn.auth_failed_since ?? new Date().toISOString(),
        })
        .eq("id", conn.id);

      if (run?.id) {
        await admin
          .from("sync_runs")
          .update({
            status: "failed",
            error_summary: msg.slice(0, 500),
            finished_at: new Date().toISOString(),
          })
          .eq("id", run.id);
      }
      results.push({ id: conn.id, connector: conn.connector_id, status: "failed" });
    }
  }

  return NextResponse.json({ ok: true, processed: results.length, results });
}
