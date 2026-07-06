import Image from "next/image";
import Link from "next/link";
import { Check, Crown, ArrowRight, TrendingUp, Clock, Shield, Users, Wallet, Headphones } from "lucide-react";

const REQS = [
  "Valid Nigerian driver&rsquo;s license (FRSC-issued)",
  "Vehicle registration in your name",
  "Comprehensive or third-party insurance certificate",
  "National ID (NIN) slip or card",
  "Clear front photo of your service vehicle",
  "18+, Lagos-based for launch (other cities opening soon)",
];

const PERKS = [
  { Icon: TrendingUp, t: "Earn more", d: "Top pros average ₦350k/month. Premium members tip generously." },
  { Icon: Clock, t: "Set your hours", d: "Go online when you want. Turn off the toggle anytime." },
  { Icon: Shield, t: "Insured", d: "Every job is covered. We protect you and the customer." },
  { Icon: Wallet, t: "Weekly payouts", d: "Direct deposit to your bank. No middlemen, no delays." },
  { Icon: Users, t: "Verified network", d: "Background-checked customers. No anonymous bookings." },
  { Icon: Headphones, t: "24/7 support", d: "Real humans on standby. We have your back on every trip." },
];

export default function BecomeAProPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-navy text-white">
        <div className="absolute inset-0 -z-10">
          <Image
            src="https://images.unsplash.com/photo-1687422810308-9841bbd740d7?auto=format&fit=crop&w=1600&q=80"
            alt="Maxton Pro driver"
            fill
            className="object-cover opacity-30"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-b from-navy/80 via-navy/85 to-navy" />
        </div>
        <div className="container-page pt-16 md:pt-24 pb-20 md:pb-28">
          <span className="eyebrow-light">• Become a Pro</span>
          <h1 className="h1 mt-3 text-white max-w-3xl">
            Drive your business. <span className="text-white/60">Not the queue.</span>
          </h1>
          <p className="mt-6 text-white/75 max-w-xl text-base md:text-lg">
            Join the verified network of tow operators, mobile mechanics, locksmiths and battery techs powering rescues across Nigeria.
          </p>
          <div className="mt-9 flex flex-col sm:flex-row gap-3">
            <a href="#apply" className="btn-light !py-4 !px-7">
              Start application
              <ArrowRight size={16} />
            </a>
            <a href="#requirements" className="btn-outline-light !py-4 !px-7">
              View requirements
            </a>
          </div>
        </div>
      </section>

      {/* Perks */}
      <section className="section bg-white">
        <div className="container-page">
          <div className="max-w-2xl">
            <span className="eyebrow">• Why partner with Maxton</span>
            <h2 className="h2 mt-3 text-navy">Built to make pros win.</h2>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PERKS.map(({ Icon, t, d }) => (
              <div key={t} className="card p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                  <Icon size={18} />
                </div>
                <h3 className="mt-5 text-lg font-extrabold text-navy">{t}</h3>
                <p className="mt-2 text-sm text-ink-500 leading-relaxed">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Requirements */}
      <section id="requirements" className="section bg-ink-50">
        <div className="container-page">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="eyebrow">• Requirements</span>
              <h2 className="h2 mt-3 text-navy">What you&rsquo;ll need.</h2>
              <p className="mt-4 text-ink-500 text-base md:text-lg">
                Verification takes 24 hours. Once approved, you&rsquo;re live and earning the same day.
              </p>
            </div>
            <div className="lg:col-span-7">
              <ul className="card p-7 space-y-4">
                {REQS.map((r) => (
                  <li key={r} className="flex items-start gap-3 text-[15px] text-ink-700">
                    <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-navy text-white shrink-0">
                      <Check size={14} />
                    </span>
                    <span dangerouslySetInnerHTML={{ __html: r }} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Apply */}
      <section id="apply" className="section bg-white">
        <div className="container-page">
          <div className="rounded-3xl bg-navy text-white p-10 md:p-16 text-center">
            <Crown className="mx-auto text-white/40" size={36} />
            <h2 className="h2 mt-6 text-white">Ready to roll?</h2>
            <p className="mt-4 text-white/80 max-w-md mx-auto">
              Download the Maxton app, toggle to <b>I&rsquo;m a Pro</b> on the sign-up screen, and upload your documents. We&rsquo;ll verify within 24 hours.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
              <Link href="/become-a-pro/apply" className="btn-light">
                Start application
                <ArrowRight size={16} />
              </Link>
              <Link href="/#download" className="btn-outline-light">
                Download the app
              </Link>
              <Link href="/contact" className="btn-outline-light">
                Talk to partner team
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
