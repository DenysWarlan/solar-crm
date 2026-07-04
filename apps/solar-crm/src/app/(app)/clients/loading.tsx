/**
 * Route-level loading skeleton (UX-DR8): matches the client list layout so the
 * page never flashes blank while the server query runs.
 */
export default function ClientsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-32 animate-pulse rounded bg-muted" />
          <div className="h-4 w-20 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-9 w-32 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-9 w-full max-w-md animate-pulse rounded bg-muted" />
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="h-11 bg-muted/60" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex h-11 items-center gap-4 border-t border-border px-4">
            <div className="h-4 w-40 animate-pulse rounded bg-muted" />
            <div className="h-4 w-56 animate-pulse rounded bg-muted" />
            <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
