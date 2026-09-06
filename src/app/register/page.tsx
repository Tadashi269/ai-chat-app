import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { ThemeToggle } from "@/components/theme-toggle";

export default function RegisterPage() {
  const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID);
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)]">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="font-mono text-[15px] text-[var(--ink)]">Orbit</span>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center px-6 pb-16">
        <Suspense>
          <AuthForm mode="register" googleEnabled={googleEnabled} />
        </Suspense>
      </main>
    </div>
  );
}
