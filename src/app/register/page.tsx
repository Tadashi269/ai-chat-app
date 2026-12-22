import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { AuthShell } from "@/components/auth-shell";
import { getSession } from "@/lib/session";

export default async function RegisterPage() {
  // Checked here, not in proxy.ts: a revoked cookie there would redirect forever.
  if (await getSession()) redirect("/");
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID);
  return (
    <AuthShell>
      <Suspense>
        <AuthForm mode="register" googleEnabled={googleEnabled} />
      </Suspense>
    </AuthShell>
  );
}
