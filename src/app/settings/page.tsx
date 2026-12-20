import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { SettingsView } from "@/components/SettingsView";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { getServerLocale } from "@/lib/i18n/server-locale";

export default async function SettingsPage() {
  const locale = await getServerLocale();
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/settings");
  if (ws.state === "no_org") redirect("/onboarding");

  const { snapshot, auditEvents, userEmail, isSuperAdmin, userOrgs } = ws;

  return (
    <AppShell
      locale={locale}
      activeOrgId={snapshot.org.id}
      orgName={locale === "ar" ? snapshot.org.nameAr : snapshot.org.nameEn}
      planLabel={snapshot.org.planId.toUpperCase()}
      lastSyncAt={snapshot.lastSyncAt}
      userEmail={userEmail}
      isSuperAdmin={isSuperAdmin}
      userOrgs={userOrgs}
    >
      <SettingsView
        locale={locale}
        org={snapshot.org}
        usage={snapshot.usage}
        plans={snapshot.plans}
        members={snapshot.members}
        invitations={snapshot.invitations}
        auditEvents={auditEvents}
      />
    </AppShell>
  );
}
