import Link from "next/link";
import { Instagram, Twitter, Facebook, Linkedin, MapPin, Mail, Phone } from "lucide-react";
import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="bg-navy text-white">
      <div className="container-page py-16 md:py-20">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-4">
            <Logo light size="lg" />
            <p className="mt-5 max-w-sm text-sm text-white/70 leading-relaxed">
              Premium roadside rescue & on-demand mechanics for Nigerian drivers. Track help in real time, around the clock.
            </p>
            <div className="mt-6 flex gap-2.5">
              {[
                { Icon: Instagram, label: "Instagram" },
                { Icon: Twitter, label: "Twitter" },
                { Icon: Facebook, label: "Facebook" },
                { Icon: Linkedin, label: "LinkedIn" },
              ].map(({ Icon, label }) => (
                <a
                  key={label}
                  href="#"
                  aria-label={label}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 text-white/70 transition hover:border-white hover:text-white"
                >
                  <Icon size={16} />
                </a>
              ))}
            </div>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">Product</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li><Link href="/#services" className="hover:text-white">Services</Link></li>
              <li><Link href="/#how" className="hover:text-white">How it works</Link></li>
              <li><Link href="/#membership" className="hover:text-white">Membership</Link></li>
              <li><Link href="/#download" className="hover:text-white">Get the app</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">Company</h4>
            <ul className="mt-4 space-y-2.5 text-sm text-white/80">
              <li><Link href="/become-a-pro" className="hover:text-white">Become a Pro</Link></li>
              <li><Link href="/#founder" className="hover:text-white">Founder</Link></li>
              <li><Link href="/#coverage" className="hover:text-white">Coverage</Link></li>
              <li><Link href="/contact" className="hover:text-white">Contact</Link></li>
              <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
              <li><Link href="/delete-account" className="hover:text-white">Delete account</Link></li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">Reach us</h4>
            <ul className="mt-4 space-y-3 text-sm text-white/80">
              <li className="flex items-start gap-3">
                <MapPin size={16} className="mt-0.5 text-white/60 shrink-0" />
                <span>Iyana Ipaja, Lagos · Nigeria</span>
              </li>
              <li className="flex items-start gap-3">
                <Phone size={16} className="mt-0.5 text-white/60 shrink-0" />
                <div className="flex flex-col gap-0.5">
                  <a href="tel:+2348109964986" className="hover:text-white">+234 810 996 4986</a>
                  <a href="tel:+2348161316710" className="hover:text-white">+234 816 131 6710</a>
                </div>
              </li>
              <li className="flex items-center gap-3">
                <Mail size={16} className="text-white/60 shrink-0" />
                <a href="mailto:hello@maxtonautoz.com" className="hover:text-white">hello@maxtonautoz.com</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-14 border-t border-white/10 pt-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <p className="text-xs text-white/50">© {new Date().getFullYear()} Maxton Autoz. All rights reserved.</p>
          <div className="flex gap-5 text-xs text-white/60">
            <Link href="/privacy-policy" className="hover:text-white">Privacy</Link>
            <Link href="/privacy-policy#account-deletion" className="hover:text-white">Delete account</Link>
            <Link href="#" className="hover:text-white">Terms</Link>
            <Link href="#" className="hover:text-white">Cookies</Link>
            <span className="flex items-center gap-1.5">
              <span className="pulse-dot" />
              <span className="ml-3">Dispatch live</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
