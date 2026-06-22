import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Maxton Autoz — Premium roadside assistance & on-demand mechanics in Nigeria",
  description:
    "24/7 emergency towing, mobile mechanics, battery jumps, tire changes and lockouts — dispatched in 15 minutes across Lagos. Track your rescue live.",
  keywords: [
    "roadside assistance Nigeria",
    "emergency tow Lagos",
    "mobile mechanic Lagos",
    "battery boost Nigeria",
    "car rental Nigeria",
    "Maxton Autoz",
  ],
  openGraph: {
    title: "Maxton Autoz — Stranded? We're on our way.",
    description: "24/7 premium roadside rescue + on-demand mechanics. Live tracking. Verified pros. Insured payouts.",
    type: "website",
  },
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='22' fill='%230A2540'/%3E%3Ctext x='50' y='68' font-size='62' font-weight='900' text-anchor='middle' fill='%23FFFFFF' font-family='system-ui'%3EM%3C/text%3E%3C/svg%3E",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-white text-navy">
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
