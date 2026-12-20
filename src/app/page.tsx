import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DashboardView } from "@/components/DashboardView";
import WelcomePage from "@/app/welcome/page";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { getServerLocale } from "@/lib/i18n/server-locale";

export default async function HomePage() {
  const ws = await loadWorkspace();
  if (ws.state === "unauthenticated") {
    return <WelcomePage />;
  }
  if (ws.state === "no_org") {
    redirect("/onboarding");
  }

  const locale = await getServerLocale();
  const { snapshot, userEmail, isSuperAdmin, userOrgs } = ws;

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
      <DashboardView locale={locale} snapshot={snapshot} />
    </AppShell>
  );
}
