/** Placeholder shapes shown instantly while a page loads, so navigation never feels stuck. */

export function TitleSkeleton() {
  return <div className="skeleton h-8 w-48" />;
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <TitleSkeleton />
      <div className="flex gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="skeleton h-8 w-24 !rounded-full" />
        ))}
      </div>
      <div className="ios-card divide-y divide-separator overflow-hidden">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <div className="skeleton h-4 w-8" />
            <div className="skeleton h-4 flex-1" style={{ maxWidth: `${60 - (i % 3) * 12}%` }} />
            <div className="skeleton h-5 w-16 !rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardsSkeleton({ cards = 4, tall = false }: { cards?: number; tall?: boolean }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <TitleSkeleton />
      <div className="grid gap-4 sm:grid-cols-2">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className={`ios-card space-y-3 p-5 ${tall ? "h-72" : ""}`}>
            <div className="skeleton h-4 w-1/3" />
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <TitleSkeleton />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 4 }, (_, c) => (
          <div key={c} className="min-w-64 flex-1 space-y-2 rounded-2xl bg-black/[0.035] p-2 dark:bg-white/[0.06]">
            <div className="skeleton h-4 w-20" />
            {Array.from({ length: 3 - (c % 2) }, (_, i) => (
              <div key={i} className="ios-card space-y-2 p-3">
                <div className="skeleton h-3.5 w-4/5" />
                <div className="skeleton h-3 w-1/3" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-[1fr_280px]" aria-busy="true" aria-label="Loading">
      <div className="space-y-4">
        <div className="skeleton h-4 w-16" />
        <div className="skeleton h-8 w-3/4" />
        <div className="ios-card space-y-2 p-5">
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-5/6" />
          <div className="skeleton h-3 w-2/3" />
        </div>
      </div>
      <div className="ios-card space-y-3 p-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="skeleton h-9 w-full" />
        ))}
      </div>
    </div>
  );
}
