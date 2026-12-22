"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";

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
      title={dark ? "Light mode" : "Dark mode"}
      className="btn-quiet"
    >
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}
