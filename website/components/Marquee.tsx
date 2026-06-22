const ITEMS = [
  "24/7 dispatch ★",
  "Lagos · Abuja (Q2)",
  "Verified providers",
  "Insured payouts",
  "Average ETA 15 min",
  "Mobile mechanic",
  "Premium fleet",
  "4.9★ customer rating",
];

export default function Marquee() {
  const items = [...ITEMS, ...ITEMS];
  return (
    <section aria-hidden className="border-y border-ink-200 bg-white overflow-hidden">
      <div className="flex animate-marquee whitespace-nowrap py-4">
        {items.map((it, i) => (
          <div key={i} className="mx-8 flex items-center gap-3 shrink-0">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-ink-500">{it}</span>
            <span className="h-1 w-1 rounded-full bg-navy/30" />
          </div>
        ))}
      </div>
    </section>
  );
}
