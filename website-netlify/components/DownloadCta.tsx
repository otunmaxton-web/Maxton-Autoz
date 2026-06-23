import Link from "next/link";
import { Apple, Smartphone, QrCode } from "lucide-react";

export default function DownloadCta() {
  return (
    <section id="download" className="section-tight bg-navy text-white relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(90,168,255,0.18),_transparent_50%)]" />
      <div className="container-page relative">
        <div className="rounded-[2rem] border border-white/10 bg-white/5 p-8 md:p-14 backdrop-blur grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <span className="eyebrow-light">• Download</span>
            <h2 className="h2 mt-3 text-white">The fastest way to get rescued.</h2>
            <p className="mt-4 text-white/75 max-w-md">
              Available on iPhone and Android. Sign up in 60 seconds with email or Google — add a vehicle, and you&rsquo;re road-ready.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row gap-3">
              <a href="#" className="inline-flex items-center gap-3 rounded-2xl border border-white/15 bg-black/30 px-5 py-3 hover:bg-black/50 transition">
                <Apple size={26} />
                <div className="text-left leading-tight">
                  <div className="text-[10px] uppercase tracking-wider text-white/60">Download on the</div>
                  <div className="text-base font-bold">App Store</div>
                </div>
              </a>
              <a href="#" className="inline-flex items-center gap-3 rounded-2xl border border-white/15 bg-black/30 px-5 py-3 hover:bg-black/50 transition">
                <Smartphone size={24} />
                <div className="text-left leading-tight">
                  <div className="text-[10px] uppercase tracking-wider text-white/60">Get it on</div>
                  <div className="text-base font-bold">Google Play</div>
                </div>
              </a>
            </div>

            <p className="mt-6 text-xs text-white/55">
              Already have the app? <Link href="#" className="font-bold text-white underline">Open Maxton</Link>
            </p>
          </div>

          {/* Phone mockup */}
          <div className="flex items-center justify-center">
            <div className="relative">
              <div className="absolute -inset-10 bg-white/5 rounded-[3rem] blur-3xl" />
              <div className="relative w-[260px] h-[520px] rounded-[2.5rem] bg-gradient-to-br from-white/95 to-white/85 p-2.5 shadow-glow border border-white/15">
                <div className="w-full h-full rounded-[2rem] bg-navy overflow-hidden p-5 text-white">
                  <div className="flex justify-between items-center text-[10px] font-bold text-white/70">
                    <span>9:41</span>
                    <span>• • •</span>
                  </div>
                  <div className="mt-7 flex items-center justify-between">
                    <div className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center font-black text-base">M</div>
                    <div className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[10px] font-semibold">
                      <span>Search & chat</span>
                    </div>
                  </div>
                  <div className="mt-7">
                    <div className="text-[12px] text-white/75">Good evening,</div>
                    <div className="text-2xl font-black tracking-tight mt-0.5">Test</div>
                  </div>
                  <div className="mt-5 rounded-2xl bg-white/10 p-3 flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center">⚠</div>
                    <div className="flex-1">
                      <div className="text-[12px] font-bold">Request towing now</div>
                      <div className="text-[10px] text-white/60">One-tap rescue · ETA ~15 min</div>
                    </div>
                    <span>›</span>
                  </div>
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {["Tow", "Battery", "Tire", "Lockout"].map((q) => (
                      <div key={q} className="rounded-xl bg-white/95 text-navy py-2.5 text-center text-[10px] font-bold">
                        <div className="text-base mb-0.5">○</div>
                        {q}
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 rounded-xl bg-white/10 px-3 py-2 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    <span className="text-[10px] text-white/80">4 pros nearby · avg ETA <b>15 min</b></span>
                  </div>
                  <div className="mt-4 text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">BROWSE SERVICES</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
