"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { Menu, X, LayoutDashboard, LogOut, Briefcase } from "lucide-react";
import Logo from "./Logo";
import clsx from "clsx";
import { useAuth } from "@/lib/authContext";

const NAV = [
  { label: "Services", href: "/#services" },
  { label: "Book", href: "/book" },
  { label: "Quote", href: "/quote" },
  { label: "Fleet", href: "/services/fleet-maintenance" },
  { label: "About", href: "/#founder" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  // Pros never see the customer "Become a Pro" upsell, and their header
  // dashboard link resolves to their own surface instead of /dashboard.
  const isPro = user?.role === "mechanic";
  const dashboardHref = isPro ? "/pro/dashboard" : "/dashboard";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={clsx(
        "sticky top-0 z-50 w-full transition-all border-b",
        scrolled
          ? "border-white/10 bg-navy/95 backdrop-blur-md"
          : "border-transparent bg-navy",
      )}
    >
      <div className="container-page flex h-16 md:h-20 items-center justify-between">
        <Link href="/" aria-label="Maxton Autoz home">
          <Logo light />
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className="px-3.5 py-2 text-sm font-semibold text-white/80 transition hover:text-white"
            >
              {n.label}
            </Link>
          ))}
          {!isPro && (
            <Link
              href="/become-a-pro"
              className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/10 hover:bg-gold/20 text-gold px-3.5 py-1.5 text-[13px] font-bold transition"
            >
              <Briefcase size={13} /> Become a Pro
            </Link>
          )}
        </nav>

        <div className="hidden lg:flex items-center gap-2">
          {isLoading ? (
            <span className="text-xs text-white/40 px-3">…</span>
          ) : isAuthenticated && user ? (
            <>
              <Link
                href={dashboardHref}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/85 hover:text-white px-3"
              >
                <LayoutDashboard size={14} /> {user.name.split(" ")[0]}
              </Link>
              <button
                onClick={logout}
                aria-label="Sign out"
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gold px-5 py-2.5 text-[13px] font-bold text-navy transition hover:opacity-90 active:scale-[0.98]"
              >
                <LogOut size={13} /> Sign out
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="text-sm font-semibold text-white/80 hover:text-white px-3">
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-gold px-5 py-2.5 text-[13px] font-bold text-navy transition hover:opacity-90 active:scale-[0.98]"
              >
                Register
              </Link>
            </>
          )}
        </div>

        <button
          aria-label="Toggle menu"
          className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden border-t border-white/10 bg-navy">
          <div className="container-page py-4 flex flex-col gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-base font-semibold text-white/85 hover:bg-white/5"
              >
                {n.label}
              </Link>
            ))}
            <Link
              href="/become-a-pro"
              onClick={() => setOpen(false)}
              className={clsx(
                "rounded-xl border border-gold/60 bg-gold/10 px-4 py-3 text-base font-bold text-gold hover:bg-gold/20 inline-flex items-center gap-2",
                isPro && "hidden",
              )}
            >
              <Briefcase size={14} /> Become a Pro
            </Link>
            {isAuthenticated && user ? (
              <>
                <Link
                  href={dashboardHref}
                  onClick={() => setOpen(false)}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3.5 text-[14px] font-bold text-navy"
                >
                  <LayoutDashboard size={14} /> Dashboard
                </Link>
                <button
                  onClick={() => { setOpen(false); logout(); }}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full bg-gold px-5 py-3.5 text-[14px] font-bold text-navy"
                >
                  <LogOut size={14} /> Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="mt-2 w-full inline-flex items-center justify-center rounded-full border border-white/20 px-5 py-3.5 text-[14px] font-bold text-white"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setOpen(false)}
                  className="mt-2 w-full inline-flex items-center justify-center rounded-full bg-gold px-5 py-3.5 text-[14px] font-bold text-navy"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
