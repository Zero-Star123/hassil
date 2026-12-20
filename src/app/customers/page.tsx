import React from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CustomersView } from "@/components/CustomersView";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { getServerLocale } from "@/lib/i18n/server-locale";

export default async function CustomersPage() {
  const locale = await getServerLocale();
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/customers");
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
      <CustomersView
        locale={locale}
        initialCustomers={snapshot.customers}
        invoices={snapshot.invoices}
      />
    </AppShell>
  );
}
