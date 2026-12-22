"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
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
  const pathname = usePathname();
  // Remembers the page the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)] md:flex-row"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpenOn(null);
      }}
    >
      <div className="flex items-center justify-between bg-[var(--sidebar)] px-4 py-1.5 md:hidden">
        <span className="font-mono text-[15px] font-medium text-[var(--ink)]">Orbit</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="threads"
          onClick={() => setOpenOn(open ? null : pathname)}
          className="btn min-h-11 px-3 text-[14px] text-[var(--ink)] hover:bg-[var(--surface)] active:bg-[var(--border)]"
        >
          {open ? "Close" : "Threads"}
        </button>
      </div>
      <div
        id="threads"
        className={`${open ? "flex" : "hidden"} min-h-0 flex-1 md:flex md:flex-none`}
      >
        <ChatSidebar email={email} plan={plan} />
      </div>
      <main
        id="main"
        className={`${open ? "hidden" : "flex"} min-h-0 min-w-0 flex-1 flex-col overflow-y-auto md:flex`}
      >
        {children}
      </main>
    </div>
  );
}
