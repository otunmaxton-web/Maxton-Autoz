import Image from "next/image";
import Link from "next/link";
import { Quote, Linkedin, Mail, ArrowRight, ShieldCheck, MapPin } from "lucide-react";
import founder from "@/public/founder.jpg";

export default function Founder() {
  return (
    <section id="founder" className="section bg-white relative overflow-hidden">
      {/* decorative gold accent lines (subtle) */}
      <div aria-hidden className="absolute -top-12 right-0 hidden lg:block">
        <div className="h-1 w-40 bg-gold rounded-full" />
        <div className="mt-3 h-1 w-24 bg-gold/60 rounded-full ml-auto" />
      </div>

      <div className="container-page">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16 items-center">
          {/* Left: copy */}
          <div className="lg:col-span-6 order-2 lg:order-1">
            <span className="eyebrow">• Meet the founder</span>

            <div className="mt-5 relative">
              <Quote className="absolute -top-4 -left-2 text-navy/10" size={64} />
              <p className="relative font-display text-3xl md:text-5xl font-black tracking-[-0.025em] leading-[1.05] text-navy">
                Your one-stop
                <br />
                <span className="text-navy/40">car solution.</span>
              </p>
            </div>

            <div className="mt-8 flex items-center gap-3">
              <div className="h-px flex-1 bg-ink-200 max-w-[60px]" />
              <span className="text-[11px] font-black uppercase tracking-[0.22em] text-ink-500">
                Founder &amp; CEO
              </span>
            </div>

            <h3 className="mt-3 font-display text-2xl md:text-3xl font-black text-navy">
              Moyosore David
            </h3>

            <p className="mt-5 text-ink-700 text-[15px] md:text-base leading-relaxed max-w-xl">
              Maxton Autoz &amp; Services provides reliable, convenient, and affordable automotive
              care all in one place. From roadside rescue and inspections to repairs and routine
              maintenance, we keep your vehicle running smoothly so you can drive with complete
              peace of mind.
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-md">
              {[
                { Icon: ShieldCheck, k: "Licensed", v: "Verified operator" },
                { Icon: MapPin, k: "Lagos, NG", v: "HQ" },
                { Icon: Mail, k: "Direct line", v: "Founder access" },
              ].map(({ Icon, k, v }) => (
                <div key={k} className="rounded-2xl border border-ink-200 bg-white p-3">
                  <Icon size={16} className="text-navy" />
                  <div className="mt-2 text-[13px] font-extrabold text-navy">{k}</div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-ink-500 mt-0.5">
                    {v}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/contact" className="btn-primary">
                Reach the team
                <ArrowRight size={16} />
              </Link>
              <a
                href="mailto:hello@maxtonautoz.com"
                className="btn-ghost"
              >
                <Mail size={16} />
                hello@maxtonautoz.com
              </a>
              <a
                href="#"
                aria-label="LinkedIn"
                className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-ink-200 bg-white text-navy transition hover:bg-ink-50"
              >
                <Linkedin size={16} />
              </a>
            </div>
          </div>

          {/* Right: portrait */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="relative mx-auto max-w-md">
              {/* Background plate */}
              <div className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-navy via-navy to-navy-deep" />
              {/* Gold accent diagonals */}
              <div
                aria-hidden
                className="absolute top-6 right-2 w-14 h-3 -rotate-[28deg] rounded-sm bg-gold opacity-90"
              />
              <div
                aria-hidden
                className="absolute top-14 right-6 w-9 h-2.5 -rotate-[28deg] rounded-sm bg-gold opacity-70"
              />
              <div
                aria-hidden
                className="absolute bottom-6 left-2 w-20 h-3 -rotate-[28deg] rounded-sm bg-gold opacity-80"
              />
              <div
                aria-hidden
                className="absolute bottom-14 left-6 w-12 h-2.5 -rotate-[28deg] rounded-sm bg-gold opacity-50"
              />

              {/* Portrait card */}
              <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] shadow-cardLg ring-1 ring-white/10">
                <div className="absolute inset-0 overflow-hidden">
                  <Image
                    src={founder}
                    alt="Moyosore David — Founder & CEO, Maxton Autoz"
                    fill
                    sizes="(min-width: 1024px) 480px, 90vw"
                    className="object-cover"
                    style={{ objectPosition: "85% center", transform: "scale(1.55)", transformOrigin: "75% 45%" }}
                    priority={false}
                  />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-navy/95 via-navy/65 to-transparent">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-white font-display text-xl font-black tracking-tight">
                        Moyosore David
                      </div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/75 mt-1">
                        Founder · Maxton Autoz
                      </div>
                    </div>
                    <span className="rounded-full bg-gold px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.16em] text-navy">
                      CEO
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
