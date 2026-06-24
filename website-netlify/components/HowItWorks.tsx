import Image from "next/image";
import { Pointer, Users, Navigation, Sparkles } from "lucide-react";

const STEPS = [
  {
    Icon: Pointer,
    title: "Request rescue",
    desc: "One tap from the home screen. Tell us your service — we already know your car and location.",
  },
  {
    Icon: Users,
    title: "Match instantly",
    desc: "We dispatch the nearest verified pro, share their name, photo, vehicle and rating up-front.",
  },
  {
    Icon: Navigation,
    title: "Track live",
    desc: "Watch your pro approach on the map in real time. ETA, route and arrival updates included.",
  },
  {
    Icon: Sparkles,
    title: "Back on the road",
    desc: "Pay securely in-app, rate your pro, and download the trip receipt to your email.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how" className="section bg-white">
      <div className="container-page">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <span className="eyebrow">• How it works</span>
            <h2 className="h2 mt-3 text-navy">From SOS to sorted, in four taps.</h2>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              We obsess about the moment between “oh no” and “on my way.” Every detail of the Maxton flow is designed to compress those minutes — transparently and respectfully.
            </p>
            <div className="mt-8 overflow-hidden rounded-3xl border border-ink-200 bg-ink-50 aspect-[4/5] max-w-md relative">
              <Image
                src="https://images.unsplash.com/photo-1737649316494-6a32b7fda654?auto=format&fit=crop&w=900&q=80"
                alt="Driver calling roadside assistance"
                fill
                className="object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-navy/90 via-navy/50 to-transparent">
                <p className="text-white text-sm font-semibold">“My battery died in Lekki. Help arrived in 11 minutes — I&rsquo;m a customer for life.”</p>
                <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">Ada O. · Lagos</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ol className="relative space-y-6">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative pl-16">
                  <div className="absolute left-0 top-0 flex h-12 w-12 items-center justify-center rounded-2xl bg-navy text-white shadow-card">
                    <s.Icon size={20} />
                  </div>
                  <div className="card p-6">
                    <div className="flex items-baseline gap-3">
                      <span className="text-[10px] font-black uppercase tracking-[0.22em] text-ink-400">
                        Step {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="h-px flex-1 bg-ink-100" />
                    </div>
                    <h3 className="h3 mt-2 text-navy">{s.title}</h3>
                    <p className="mt-2 text-sm text-ink-500 leading-relaxed">{s.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
