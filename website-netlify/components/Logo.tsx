import Image from "next/image";
import logo from "@/public/logo.png";

export default function Logo({ light = false, size = "md" }: { light?: boolean; size?: "sm" | "md" | "lg" }) {
  const dims = size === "sm" ? 36 : size === "lg" ? 64 : 44;
  return (
    <div className="flex items-center gap-3">
      <div
        className="relative overflow-hidden rounded-[10px] ring-1 ring-black/5"
        style={{ width: dims, height: dims }}
      >
        <Image
          src={logo}
          alt="Maxton Autoz logo"
          fill
          sizes={`${dims}px`}
          className="object-cover"
          priority
        />
      </div>
      <div className="leading-none">
        <div className={`font-display text-[15px] font-black tracking-tight ${light ? "text-white" : "text-navy"}`}>
          MAXTON
        </div>
        <div className={`mt-1 text-[9px] font-bold tracking-[0.32em] ${light ? "text-white/70" : "text-ink-500"}`}>
          AUTOZ &amp; SERVICES
        </div>
      </div>
    </div>
  );
}
