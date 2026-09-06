import { AppShell } from "@/components/app-shell";
import { requireSession } from "@/lib/session";
import type { Plan } from "@/lib/models";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const extra = session.user as { plan?: string };
  const plan: Plan = extra.plan === "pro" ? "pro" : "free";
  return (
    <AppShell email={session.user.email} plan={plan}>
      {children}
    </AppShell>
  );
}
