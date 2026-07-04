import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Delete your account — Maxton Autoz",
  description:
    "Delete your Maxton Autoz account from the app, from the web, or by emailing our support team. Full explanation of what we delete and what we anonymise.",
  alternates: { canonical: "/delete-account" },
  robots: { index: true, follow: true },
};

export default function DeleteAccountLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
