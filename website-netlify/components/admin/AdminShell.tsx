"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { LayoutDashboard, Users, Calendar, ClipboardList, ChevronLeft, Shield, LogOut, Trash2, Briefcase, DollarSign, Mail, Wrench, Wallet, Layers, Star, BarChart3, FileDown, Settings, ScrollText } from "lucide-react";
import { useAuth } from "@/lib/authContext";

const GROUPS: { title: string; links: { href: string; label: string; Icon: React.ElementType }[] }[] = [
  {
    title: "",
    links: [{ href: "/admin", label: "Overview", Icon: LayoutDashboard }],
  },
  {
    title: "Operations",
    links: [
      { href: "/admin/bookings", label: "Bookings", Icon: Calendar },
      { href: "/admin/quotes", label: "Quotes", Icon: ClipboardList },
      { href: "/admin/jobs", label: "Jobs", Icon: Wrench },
      { href: "/admin/contacts", label: "Contacts", Icon: Mail },
    ],
  },
  {
    title: "People",
    links: [
      { href: "/admin/users", label: "Users", Icon: Users },
      { href: "/admin/professionals", label: "Professionals", Icon: Briefcase },
      { href: "/admin/deletion-requests", label: "Deletions", Icon: Trash2 },
    ],
  },
  {
    title: "Money",
    links: [
      { href: "/admin/wallets", label: "Wallets", Icon: Wallet },
      { href: "/admin/withdrawals", label: "Payouts", Icon: DollarSign },
    ],
  },
  {
    title: "Catalog",
    links: [
      { href: "/admin/services", label: "Services", Icon: Layers },
      { href: "/admin/reviews", label: "Reviews", Icon: Star },
    ],
  },
  {
    title: "System",
    links: [
      { href: "/admin/analytics", label: "Analytics", Icon: BarChart3 },
      { href: "/admin/reports", label: "Reports", Icon: FileDown },
      { href: "/admin/settings", label: "Settings", Icon: Settings },
      { href: "/admin/logs", label: "System logs", Icon: ScrollText },
    ],
  },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, isAuthenticated, logout } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) { router.replace(`/login?redirect=${encodeURIComponent(pathname || "/admin")}`); return; }
    if (user && user.must_change_password) { router.replace("/change-password?forced=1"); return; }
    if (user && user.role !== "admin") router.replace("/dashboard");
  }, [isLoading, isAuthenticated, user, pathname, router]);

  if (isLoading || !user || user.role !== "admin") {
    return (
      <section className="section bg-ink-50 min-h-[60vh]"><div className="container-page">
        <p className="text-sm text-ink-500">Verifying admin access…</p>
      </div></section>
    );
  }

  return (
    <section className="bg-ink-50 min-h-[80vh] py-10 md:py-14">
      <div className="container-page">
        <div className="flex items-start justify-between gap-4 flex-wrap mb-8">
          <div>
            <Link href="/dashboard" className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink-500 hover:text-navy"><ChevronLeft size={12} /> User dashboard</Link>
            <div className="mt-2 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-navy text-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em]"><Shield size={11} /> Admin</span>
              <span className="text-[12px] text-ink-500 font-semibold">{user.email}</span>
            </div>
          </div>
          <button onClick={() => { logout(); router.replace("/"); }} className="btn-ghost"><LogOut size={14} /> Sign out</button>
        </div>

        <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
          <nav className="card p-3 h-fit sticky top-24">
            {GROUPS.map((g, gi) => (
              <div key={gi} className={gi > 0 ? "mt-3" : ""}>
                {g.title && (
                  <div className="px-3 pb-1 text-[10px] font-black uppercase tracking-[0.18em] text-ink-400">{g.title}</div>
                )}
                <ul className="space-y-1">
                  {g.links.map(({ href, label, Icon }) => {
                    const active = pathname === href || (href !== "/admin" && pathname?.startsWith(href));
                    return (
                      <li key={href}>
                        <Link href={href}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold transition ${active ? "bg-navy text-white" : "text-navy hover:bg-ink-50"}`}>
                          <Icon size={14} /> {label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <div className="min-w-0">{children}</div>
        </div>
      </div>
    </section>
  );
}
