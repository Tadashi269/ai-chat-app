import Link from "next/link";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  const email = process.env.SUPPORT_EMAIL;
  return (
    <main id="main" className="mx-auto max-w-[65ch] px-4 py-10 text-[var(--ink)]">
      <Link href="/" className="inline-flex min-h-11 items-center font-mono text-[15px]">
        Orbit
      </Link>
      <h1 className="mt-7 text-[28px] font-medium leading-[1.15]">{title}</h1>
      <div className="markdown mt-7">
        {children}
        {email && (
          <>
            <h2>Contact</h2>
            <p>
              Write to <a href={`mailto:${email}`}>{email}</a>.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
