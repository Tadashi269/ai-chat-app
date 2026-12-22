"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChatSidebar } from "@/components/chat-sidebar";
import { Icon } from "@/components/icon";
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
      className="flex h-dvh flex-col overflow-hidden md:flex-row"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpenOn(null);
      }}
    >
      <div className="flex items-center justify-between bg-[var(--sidebar)] px-4 py-1.5 md:hidden">
        <span className="wordmark">Orbit</span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="threads"
          onClick={() => setOpenOn(open ? null : pathname)}
          className="btn-quiet"
        >
          <Icon name={open ? "close" : "menu"} />
          {open ? "Close" : "Threads"}
        </button>
      </div>
      <div
        id="threads"
        className={`${open ? "flex" : "hidden"} min-h-0 flex-1 md:flex md:flex-none`}
      >
        <ChatSidebar email={email} plan={plan} onClose={() => setOpenOn(null)} />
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
