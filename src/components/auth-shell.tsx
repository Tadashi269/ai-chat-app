import { Markdown } from "@/components/markdown";
import { ThemeToggle } from "@/components/theme-toggle";

const REPLY = `Slice it with a step of -1. It returns a new list and leaves the original alone.

\`\`\`python
days = ["Mon", "Tue", "Wed"]
days[::-1]  # ["Wed", "Tue", "Mon"]
\`\`\`

To reverse it in place, call \`days.reverse()\` instead.`;

/** Frame for the signed-out pages: the form, beside a sample of what is behind it. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-6 py-4">
          <span className="wordmark">Orbit</span>
          <ThemeToggle />
        </header>
        <main id="main" className="flex flex-1 items-center px-6 pb-16">
          <div className="mx-auto w-full max-w-[24rem]">{children}</div>
        </main>
      </div>
      <div
        inert
        aria-hidden="true"
        className="window-light hidden items-center justify-center p-12 lg:flex"
      >
        <div className="panel flex w-full max-w-[34rem] flex-col gap-6 p-8">
          <p className="bubble self-end">How do I reverse a list in Python?</p>
          <Markdown text={REPLY} />
        </div>
      </div>
    </div>
  );
}
