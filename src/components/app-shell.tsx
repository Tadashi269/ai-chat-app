import { ChatSidebar } from "@/components/chat-sidebar";
import type { Plan } from "@/lib/models";

export function AppShell({
  children,
  email,
  plan,
}: {
  children: React.ReactNode;
  email: string;
  plan: Plan;
}) {
  return (
    <div className="flex h-dvh overflow-hidden bg-[var(--bg)]">
      <ChatSidebar email={email} plan={plan} />
      <main id="main" className="flex min-w-0 flex-1 flex-col">
        {children}
      </main>
    </div>
  );
}
