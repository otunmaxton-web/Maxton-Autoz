"use client";
import { useState } from "react";
import { Plus, Minus } from "lucide-react";

const FAQS = [
  {
    q: "How long does Maxton take to dispatch?",
    a: "Our average ETA across Lagos is 15 minutes. Premium members get priority dispatch, typically under 10 minutes. You&rsquo;ll see the exact ETA before confirming any booking.",
  },
  {
    q: "Are your providers vetted?",
    a: "Every Maxton Pro must submit NIN, driver&rsquo;s license, vehicle registration, insurance certificate and a clear vehicle photo. We verify within 24 hours before activation, and re-verify periodically.",
  },
  {
    q: "How is pricing calculated?",
    a: "All services have transparent flat-rate base pricing displayed in the app before you book. No surge. No surprises. Final price is locked in when you confirm.",
  },
  {
    q: "What if my pro damages my car?",
    a: "Every Maxton trip is covered by chain-of-custody insurance. File a claim in-app within 48 hours and our team will process it within 5 business days.",
  },
  {
    q: "Can I use Maxton outside Lagos?",
    a: "Lagos is our first launch city. Abuja goes live Q2 2026, with Port Harcourt, Ibadan, Kano and Benin City following. Join the waitlist on the Coverage section.",
  },
  {
    q: "How does Maxton Premium membership work?",
    a: "₦4,999/month gets you unlimited rescues, priority dispatch, 20% off services, a free monthly diagnostic, family coverage and 24/7 white-glove concierge. Cancel anytime.",
  },
  {
    q: "How do I become a Maxton Pro?",
    a: "Apply on the Become a Pro page — you&rsquo;ll need a valid driver&rsquo;s license, vehicle registration, insurance and NIN. Verification takes 24 hours, then you&rsquo;re activated and earning.",
  },
  {
    q: "What payment methods do you accept?",
    a: "Cards, bank transfer, USSD and Paystack — all NGN. Premium membership is billed monthly. Receipts are emailed automatically.",
  },
];

export default function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="faq" className="section bg-white">
      <div className="container-page">
        <div className="text-center max-w-2xl mx-auto">
          <span className="eyebrow">• FAQ</span>
          <h2 className="h2 mt-3 text-navy">Everything drivers ask us.</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg">
            Don&rsquo;t see your question? <a href="/contact" className="font-bold text-navy underline">Reach us</a>.
          </p>
        </div>

        <div className="mt-12 max-w-3xl mx-auto space-y-3">
          {FAQS.map((f, i) => {
            const isOpen = open === i;
            return (
              <div
                key={f.q}
                className={`overflow-hidden rounded-2xl border transition ${
                  isOpen ? "border-navy bg-white shadow-card" : "border-ink-200 bg-white"
                }`}
              >
                <button
                  className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left"
                  onClick={() => setOpen(isOpen ? null : i)}
                  aria-expanded={isOpen}
                >
                  <span className="text-base font-extrabold text-navy">{f.q}</span>
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${
                      isOpen ? "bg-navy text-white" : "bg-ink-50 text-navy"
                    }`}
                  >
                    {isOpen ? <Minus size={16} /> : <Plus size={16} />}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 -mt-2">
                    <p
                      className="text-sm text-ink-500 leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: f.a }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
