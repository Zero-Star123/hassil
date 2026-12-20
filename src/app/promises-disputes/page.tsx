import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { PromisesDisputesView } from "@/components/PromisesDisputesView";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { getServerLocale } from "@/lib/i18n/server-locale";

export default async function PromisesDisputesPage() {
  const locale = await getServerLocale();
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/promises-disputes");
  if (ws.state === "no_org") redirect("/onboarding");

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
      <PromisesDisputesView
        locale={locale}
        initialPromises={snapshot.promises}
        initialDisputes={snapshot.disputes}
        customers={snapshot.customers}
        invoices={snapshot.invoices}
        todayIso={snapshot.todayIso}
      />
    </AppShell>
  );
}
