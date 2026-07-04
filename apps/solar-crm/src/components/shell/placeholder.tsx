import { Construction } from 'lucide-react';

/**
 * Temporary stub for a nav destination whose real surface is built in a later
 * story. Keeps every sidebar link reachable (no 404s) while making it explicit
 * the page is not yet implemented.
 */
export function Placeholder({
  title,
  story,
}: {
  title: string;
  story: string;
}) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-background p-6 text-muted-foreground">
        <Construction className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <p className="text-sm">
          <span className="font-medium text-foreground">Coming soon.</span> This
          screen is delivered in {story}.
        </p>
      </div>
    </div>
  );
}
