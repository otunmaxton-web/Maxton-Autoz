const STATS = [
  { k: "10,800+", v: "Rescues dispatched" },
  { k: "15 min", v: "Average ETA in Lagos" },
  { k: "4.9★", v: "Customer rating" },
  { k: "24 / 7", v: "Always-on dispatch" },
];

export default function Stats() {
  return (
    <section className="bg-navy text-white">
      <div className="container-page py-16 md:py-20">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-10 gap-x-6">
          {STATS.map((s) => (
            <div key={s.v} className="text-center lg:text-left">
              <div className="font-display text-4xl md:text-5xl font-black tracking-[-0.02em]">
                {s.k}
              </div>
              <div className="mt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">
                {s.v}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
