import React from "react";
import { SignupForm } from "@/components/SignupForm";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; billing?: string }>;
}) {
  const params = await searchParams;
  return (
    <SignupForm
      initialPlan={params.plan ?? null}
      initialBilling={params.billing === "annual" ? "annual" : "monthly"}
    />
  );
}
