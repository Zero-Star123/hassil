import React from "react";
import { InviteAcceptClient } from "@/components/InviteAcceptClient";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export default async function InvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  let userEmail: string | null = null;

  if (isSupabaseServerConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims as { email?: string } | undefined;
    userEmail = claims?.email ?? null;
  }

  return <InviteAcceptClient token={params.token ?? ""} userEmail={userEmail} />;
}
