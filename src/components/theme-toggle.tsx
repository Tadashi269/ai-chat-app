"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "orbit-theme";

type Theme = "light" | "dark";

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
    const initial =
      stored === "light" || stored === "dark"
        ? stored
        : document.documentElement.classList.contains("dark")
          ? "dark"
          : "light";
    setTheme(initial);
    applyTheme(initial);
    setReady(true);
  }, []);

  function toggle() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    localStorage.setItem(STORAGE_KEY, next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!ready}
      aria-pressed={theme === "dark"}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="btn min-h-11 min-w-11 border border-[var(--border)] px-2.5 font-mono text-[11px] text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)] active:bg-[var(--surface)] disabled:cursor-wait disabled:opacity-40"
    >
      {ready ? (theme === "dark" ? "Lt" : "Dk") : "—"}
    </button>
  );
}
