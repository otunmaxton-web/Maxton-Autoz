export default function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`flex h-9 w-9 items-center justify-center rounded-xl font-display font-black ${light ? "bg-white text-navy" : "bg-navy text-white"}`}>
        M
      </div>
      <div className="leading-none">
        <div className={`font-display text-[15px] font-black tracking-tight ${light ? "text-white" : "text-navy"}`}>
          MAXTON
        </div>
        <div className={`mt-0.5 text-[9px] font-bold tracking-[0.32em] ${light ? "text-white/70" : "text-ink-500"}`}>
          AUTOZ
        </div>
      </div>
    </div>
  );
}
