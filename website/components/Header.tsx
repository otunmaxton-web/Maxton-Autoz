"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import Logo from "./Logo";
import clsx from "clsx";

const NAV = [
  { label: "Services", href: "/#services" },
  { label: "How it works", href: "/#how" },
  { label: "Founder", href: "/#founder" },
  { label: "Membership", href: "/#membership" },
  { label: "Become a Pro", href: "/become-a-pro" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={clsx(
        "sticky top-0 z-50 w-full transition-all",
        scrolled
          ? "border-b border-ink-200/80 bg-white/85 backdrop-blur-md"
          : "bg-transparent",
      )}
    >
      <div className="container-page flex h-16 md:h-20 items-center justify-between">
        <Link href="/" aria-label="Maxton Autoz home">
          <Logo />
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="px-3.5 py-2 text-sm font-semibold text-ink-700 transition hover:text-navy"
            >
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="hidden lg:flex items-center gap-2">
          <Link href="/contact" className="text-sm font-semibold text-ink-700 hover:text-navy px-3">
            Sign in
          </Link>
          <Link href="/#download" className="btn-primary !py-2.5 !px-5 text-[13px]">
            Get the app
          </Link>
        </div>

        <button
          aria-label="Toggle menu"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-ink-200 bg-white"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-ink-200 bg-white">
          <div className="container-page py-4 flex flex-col gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-base font-semibold text-ink-700 hover:bg-ink-50"
              >
                {n.label}
              </Link>
            ))}
            <Link
              href="/#download"
              onClick={() => setOpen(false)}
              className="btn-primary mt-2 w-full !py-3.5"
            >
              Get the app
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
