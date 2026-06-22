import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  metadataBase: new URL("https://maxton-autoz-website-y4nh.vercel.app"),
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
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Maxton Autoz — Stranded? We're on our way.",
    description:
      "24/7 premium roadside rescue + on-demand mechanics. Live tracking. Verified pros. Insured payouts.",
    type: "website",
    url: "https://maxton-autoz-website-y4nh.vercel.app",
    siteName: "Maxton Autoz",
    images: ["/logo.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Maxton Autoz — Stranded? We're on our way.",
    description: "Premium roadside rescue & on-demand mechanics in Nigeria.",
    images: ["/logo.png"],
  },
  icons: {
    icon: [{ url: "/logo.png", type: "image/png" }],
    apple: [{ url: "/logo.png", sizes: "180x180", type: "image/png" }],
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
