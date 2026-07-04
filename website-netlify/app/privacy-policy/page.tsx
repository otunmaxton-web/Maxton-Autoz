import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Maxton Autoz",
  description:
    "How Maxton Autoz collects, uses, and protects your data — including how to request account deletion.",
  alternates: { canonical: "/privacy-policy" },
  robots: { index: true, follow: true },
};

export default function PrivacyPolicyPage() {
  const updated = "3 July 2026";
  return (
    <>
      <section className="bg-navy text-white">
        <div className="container-page py-16 md:py-24">
          <span className="eyebrow-light">• Legal</span>
          <h1 className="h1 mt-3 text-white max-w-2xl">Privacy Policy.</h1>
          <p className="mt-5 text-white/75 max-w-2xl text-base md:text-lg">
            Last updated: {updated}. This policy explains what we collect, why, how long we keep it, and how you can delete your data.
          </p>
        </div>
      </section>

      <section className="section bg-ink-50">
        <div className="container-page max-w-3xl prose prose-navy">
          <div className="card p-6 md:p-8 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-black text-navy">1. Data we collect</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                Name, email, phone number, saved vehicles (make/model/plate/VIN/photos), booking history, quote requests, mechanic profile (if you become a pro), and technical logs (IP address, user agent) for security.
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-black text-navy">2. How we use it</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                To operate the Maxton Autoz service — create your account, dispatch mechanics, process bookings, contact you about your requests, and meet Nigerian tax / warranty / dispute-resolution obligations.
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-black text-navy">3. Who we share with</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                Verified mechanics dispatched to your job (name + phone + address only), payment processors (Stripe, Paystack), and email delivery providers (SendGrid). We do not sell personal data.
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-black text-navy">4. Retention</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                Account data is kept while your account is active. Financial records (paid bookings, quotes) are retained for 7 years to satisfy Nigerian tax and audit requirements — but personal identifiers are stripped when you delete your account.
              </p>
            </div>

            <div id="account-deletion">
              <h2 className="font-display text-2xl font-black text-navy">5. Account deletion</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                You can request permanent deletion of your Maxton Autoz account at any time. There are three ways to do it:
              </p>
              <ul className="mt-4 space-y-2 text-sm md:text-base text-ink-700 list-disc pl-5">
                <li>In the mobile app: <strong>Account → Delete my account</strong>. Immediate.</li>
                <li>On this website: sign in and visit <Link href="/delete-account" className="underline text-navy font-semibold">maxtonautoz.com/delete-account</Link>. Immediate.</li>
                <li>By filing a request on <Link href="/delete-account#request" className="underline text-navy font-semibold">the public request form</Link> (for users who can&apos;t log in). Reviewed within 72 hours.</li>
              </ul>
              <p className="mt-4 text-sm md:text-base text-ink-700">
                <strong>What we delete:</strong> your profile, contact info, saved vehicles, mechanic profile, uploaded verification documents, authentication credentials, refresh tokens, and account preferences.
              </p>
              <p className="mt-2 text-sm md:text-base text-ink-700">
                <strong>What we retain (anonymised):</strong> completed booking and quote rows lose your name, email and phone — they are replaced with <code className="rounded bg-ink-100 px-1.5 py-0.5 text-[13px]">deleted+&lt;id&gt;@maxton.local</code>. This anonymised data cannot be re-linked to you.
              </p>
              <p className="mt-2 text-sm md:text-base text-ink-700">
                <strong>Timeframe:</strong> immediate for self-service, within 72 hours for filed requests.
              </p>
            </div>

            <div>
              <h2 className="font-display text-2xl font-black text-navy">6. Contact</h2>
              <p className="mt-3 text-sm md:text-base text-ink-700">
                Questions about this policy? Email <a href="mailto:hello@maxtonautoz.com" className="underline text-navy font-semibold">hello@maxtonautoz.com</a>. For deletion requests, use <a href="mailto:support@maxtonautoz.com" className="underline text-navy font-semibold">support@maxtonautoz.com</a> or the form on <Link href="/delete-account" className="underline text-navy font-semibold">/delete-account</Link>.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
