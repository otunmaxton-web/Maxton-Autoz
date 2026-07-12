import type { Metadata } from "next";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.maxtonautoz.com"),
  title: "Maxton Autoz & Services — Your One-Stop Auto Solution | Lagos, Nigeria",
  description:
    "Roadside assistance, auto repairs, vehicle inspections, diagnostics, brake service, oil change, detailing, fleet maintenance & more. Book online. Lagos & expanding across Nigeria.",
  keywords: [
    "auto repair Lagos", "mechanic Nigeria", "car inspection Lagos",
    "fleet maintenance Nigeria", "car detailing Lagos", "roadside assistance Nigeria",
    "engine diagnostics Lagos", "Maxton Autoz",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    title: "Maxton Autoz & Services — Your One-Stop Auto Solution",
    description: "Book any automotive service online: repairs, inspections, detailing, fleet maintenance. Lagos, Nigeria.",
    type: "website",
    url: "https://www.maxtonautoz.com",
    siteName: "Maxton Autoz & Services",
    images: ["/logo.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Maxton Autoz & Services — Your One-Stop Auto Solution",
    description: "Book any automotive service online. Lagos, Nigeria.",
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
        <Providers>
          <Header />
          <main>{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
