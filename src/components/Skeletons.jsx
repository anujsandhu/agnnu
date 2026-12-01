export function SkeletonBlock({ className = '' }) {
  return <div aria-hidden="true" className={`skeleton-shimmer ${className}`} />;
}

export function AlbumTabSkeleton() {
  const tileHeights = ['h-44', 'h-56', 'h-48', 'h-60', 'h-40', 'h-52'];
  return (
    <section
      aria-busy="true"
      aria-label="Loading album"
      className="relative z-10 flex h-full w-full flex-col pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]"
    >
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-3.5 pb-2.5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
          <SkeletonBlock className="h-6 w-20 rounded-lg" />
          <div className="flex items-center gap-1.5">
            <SkeletonBlock className="h-8 w-8 rounded-full" />
            <SkeletonBlock className="h-8 w-16 rounded-full" />
            <SkeletonBlock className="h-8 w-8 rounded-full" />
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-3 md:px-6 md:py-5">
        <div className="mx-auto mb-3.5 grid w-full max-w-6xl grid-cols-1 gap-3.5 md:grid-cols-[1.1fr_1fr]">
          <SkeletonBlock className="aspect-[4/4.35] max-h-[420px] w-full rounded-3xl md:min-h-[360px]" />
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-3 md:p-4">
            <div className="mb-3 flex items-center gap-2.5">
              <SkeletonBlock className="h-7 w-7 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <SkeletonBlock className="h-3.5 w-36 rounded-md" />
                <SkeletonBlock className="h-2.5 w-24 rounded-md" />
              </div>
            </div>
            <div className="mb-3 flex gap-1.5">
              <SkeletonBlock className="h-7 w-20 rounded-full" />
              <SkeletonBlock className="h-7 w-20 rounded-full" />
              <SkeletonBlock className="h-7 w-16 rounded-full" />
            </div>
            <SkeletonBlock className="h-8 w-full rounded-xl" />
          </div>
        </div>

        <div className="mx-auto mb-3 flex w-full max-w-6xl items-center gap-2">
          <SkeletonBlock className="h-5 w-32 rounded-md" />
        </div>
        <div className="mx-auto w-full max-w-6xl columns-2 gap-2.5 sm:columns-3 md:gap-3.5 lg:columns-4">
          {tileHeights.map((hClass, idx) => (
            <SkeletonBlock
              key={idx}
              className={`mb-2.5 w-full break-inside-avoid rounded-2xl border border-[var(--border-subtle)] md:mb-3.5 ${hClass}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function DailyTabSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading daily check-in"
      className="relative z-10 flex h-full w-full flex-col pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]"
    >
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-2.5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
          <SkeletonBlock className="h-6 w-28 rounded-lg" />
          <SkeletonBlock className="h-7 w-20 rounded-full" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-3.5 py-4 md:px-6 md:py-5">
        <div className="mx-auto w-full max-w-5xl space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card-strong)] p-4">
            <SkeletonBlock className="mb-2 h-5 w-44 rounded-lg" />
            <SkeletonBlock className="mb-3 h-3.5 w-36 rounded-md" />
            <SkeletonBlock className="h-10 w-full rounded-xl" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
              >
                <SkeletonBlock className="mb-3 h-5 w-32 rounded-md" />
                <div className="grid grid-cols-2 gap-2.5">
                  <SkeletonBlock className="aspect-[3/4] w-full rounded-xl" />
                  <SkeletonBlock className="aspect-[3/4] w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function CoupleTabSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading us space"
      className="relative z-10 flex h-full w-full flex-col pb-[calc(env(safe-area-inset-bottom,0px)+58px)] md:pb-[84px]"
    >
      <header
        className="border-b border-[var(--border-subtle)] bg-[var(--surface-header)] px-4 pb-2.5"
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 8px) + 8px)' }}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
          <SkeletonBlock className="h-6 w-36 rounded-lg" />
          <SkeletonBlock className="h-7 w-20 rounded-full" />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-3.5 py-3.5 md:px-6 md:py-5">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
            >
              <SkeletonBlock className="mb-3 h-4 w-32 rounded-md" />
              <SkeletonBlock className="mb-2 h-10 w-full rounded-xl" />
              <SkeletonBlock className="h-8 w-2/3 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TabSuspenseFallback({ activeTab }) {
  if (activeTab === 'checkin') return <DailyTabSkeleton />;
  if (activeTab === 'couple') return <CoupleTabSkeleton />;
  return <AlbumTabSkeleton />;
}
