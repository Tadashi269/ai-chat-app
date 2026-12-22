"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "orbit-theme";

function subscribe(onChange: () => void) {
  window.addEventListener("orbit:theme", onChange);
  return () => window.removeEventListener("orbit:theme", onChange);
}

export function ThemeToggle() {
  // The class on <html> is the source of truth; the inline script in layout.tsx sets it first.
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => null,
  );
  const ready = dark !== null;

  function toggle() {
    document.documentElement.classList.toggle("dark", !dark);
    localStorage.setItem(STORAGE_KEY, dark ? "light" : "dark");
    window.dispatchEvent(new Event("orbit:theme"));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!ready}
      aria-pressed={dark ?? false}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="btn min-h-11 min-w-11 border border-[var(--border)] px-2.5 text-[13px] text-[var(--muted)] hover:border-[var(--ink)] hover:text-[var(--ink)] active:bg-[var(--surface)] disabled:cursor-wait disabled:opacity-40"
    >
      {ready ? (dark ? "Light" : "Dark") : "—"}
    </button>
  );
}
