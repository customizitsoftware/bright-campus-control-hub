import { Link } from "@tanstack/react-router";
import { PublicHeader } from "@/components/layout/public-header";

export type LegalSection = { heading: string; paragraphs?: string[]; bullets?: string[] };

/** Shared layout for the Terms of Service and Privacy Policy. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: string; sections: LegalSection[] }) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="text-3xl font-semibold md:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated: {updated}</p>
        <p className="mt-6 text-muted-foreground">{intro}</p>
        <div className="mt-10 space-y-8">
          {sections.map((s, i) => (
            <section key={s.heading} aria-labelledby={`sec-${i}`}>
              <h2 id={`sec-${i}`} className="font-display text-xl font-semibold">{i + 1}. {s.heading}</h2>
              {s.paragraphs?.map((p) => <p key={p} className="mt-3 leading-7 text-muted-foreground">{p}</p>)}
              {s.bullets && <ul className="mt-3 list-disc space-y-1.5 pl-6 leading-7 text-muted-foreground">{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
            </section>
          ))}
        </div>
      </main>
      <footer className="border-t border-border bg-card">
        <nav aria-label="Legal" className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-5 py-6 text-sm text-muted-foreground">
          <Link to="/" className="hover:text-foreground">Home</Link>
          <Link to="/terms" className="hover:text-foreground">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy Policy</Link>
          <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
        </nav>
      </footer>
    </>
  );
}
