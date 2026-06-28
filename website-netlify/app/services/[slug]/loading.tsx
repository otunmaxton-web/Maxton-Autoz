/**
 * Skeleton shown while the server component fetches service detail data.
 * Mirrors the rough shape of the page so the layout shift is minimal.
 */
export default function ServiceDetailLoading() {
  return (
    <>
      {/* Breadcrumb skeleton */}
      <nav aria-hidden="true" className="bg-navy/[0.02] border-b border-ink-100">
        <div className="container-page py-3">
          <div className="h-3 w-64 rounded bg-ink-100 animate-pulse" />
        </div>
      </nav>

      {/* Hero skeleton */}
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="container-page py-14 md:py-20 relative">
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <div className="h-3 w-20 rounded bg-white/15 animate-pulse" />
              <div className="mt-4 h-10 w-3/4 rounded bg-white/15 animate-pulse" />
              <div className="mt-3 h-10 w-2/3 rounded bg-white/15 animate-pulse" />
              <div className="mt-6 space-y-2">
                <div className="h-3 w-full rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-3/4 rounded bg-white/10 animate-pulse" />
              </div>
              <div className="mt-8 flex gap-3">
                <div className="h-12 w-44 rounded-full bg-white/15 animate-pulse" />
                <div className="h-12 w-36 rounded-full bg-white/10 animate-pulse" />
              </div>
            </div>
            <div className="hidden lg:block">
              <div className="h-[420px] w-full rounded-2xl bg-white/10 animate-pulse" />
            </div>
          </div>
        </div>
      </section>

      {/* Features skeleton */}
      <section className="section bg-white">
        <div className="container-page grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <div className="h-3 w-24 rounded bg-ink-100 animate-pulse" />
            <div className="h-7 w-3/4 rounded bg-ink-100 animate-pulse" />
            <div className="h-3 w-full rounded bg-ink-100 animate-pulse" />
          </div>
          <div className="lg:col-span-7 card p-7 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-6 w-6 rounded-md bg-ink-100 animate-pulse" />
                <div className="h-3 w-2/3 rounded bg-ink-100 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
