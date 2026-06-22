import { Star, Quote } from "lucide-react";

const TESTIMONIALS = [
  {
    quote: "My battery died right outside the office on Awolowo. Maxton sent a pro in 8 minutes. The app even let me track him in real time. Lifesaver.",
    name: "Tobi A.",
    role: "Marketing Lead · Ikoyi",
  },
  {
    quote: "As someone who drives daily between Lekki and the mainland, having Maxton on my phone is like having insurance that actually shows up.",
    name: "Funke O.",
    role: "Architect · Lagos",
  },
  {
    quote: "I switched to Maxton Premium after one rescue. Priority dispatch + 20% off + concierge made it a no-brainer. Best ₦5k I spend monthly.",
    name: "Emeka N.",
    role: "Founder · Victoria Island",
  },
];

export default function Testimonials() {
  return (
    <section className="section bg-white">
      <div className="container-page">
        <div className="text-center max-w-2xl mx-auto">
          <span className="eyebrow">• Loved by drivers</span>
          <h2 className="h2 mt-3 text-navy">Real stories. Real rescues.</h2>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <figure key={t.name} className="card p-7 flex flex-col">
              <Quote className="text-navy/15" size={28} />
              <blockquote className="mt-4 flex-1 text-[15px] leading-relaxed text-ink-700">
                “{t.quote}”
              </blockquote>
              <div className="mt-6 flex items-center justify-between border-t border-ink-100 pt-4">
                <div>
                  <div className="text-sm font-extrabold text-navy">{t.name}</div>
                  <div className="text-xs text-ink-500">{t.role}</div>
                </div>
                <div className="flex gap-0.5 text-amber-500">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} size={12} fill="currentColor" stroke="currentColor" />
                  ))}
                </div>
              </div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
