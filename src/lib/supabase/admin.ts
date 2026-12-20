import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Server-only privileged Supabase client using SUPABASE_SECRET_KEY (sb_secret_...).
 * Strictly forbidden in client components or browser code.
 * Used exclusively by Cron workers, Webhook handlers, and OAuth credential vaulting.
 */
export function isAdminClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SECRET_KEY &&
      !process.env.SUPABASE_SECRET_KEY.includes("YOUR_SECRET_KEY"),
  );
}

export function createAdminClient() {
  if (!isAdminClientConfigured()) {
    throw new Error("SUPABASE_SECRET_KEY is not configured in server environment");
  }
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
