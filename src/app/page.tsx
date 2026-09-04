import { AppShell } from "@/components/app-shell";

export default function HomePage() {
  return (
    <AppShell>
      <div className="animate-fade-up flex h-full flex-col items-center justify-center px-6 text-center">
        <h1 className="font-[family-name:var(--font-display)] text-5xl tracking-tight text-[var(--ink)] sm:text-6xl">
          Orbit
        </h1>
        <p className="mt-4 max-w-sm text-[var(--muted)]">
          Pick a chat from the sidebar, or start a new one.
        </p>
      </div>
    </AppShell>
  );
}
