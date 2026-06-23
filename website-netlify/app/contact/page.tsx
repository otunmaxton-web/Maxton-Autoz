import ContactSection from "@/components/ContactSection";

export default function ContactPage() {
  return (
    <>
      <section className="bg-navy text-white">
        <div className="container-page py-16 md:py-24">
          <span className="eyebrow-light">• Contact</span>
          <h1 className="h1 mt-3 text-white max-w-2xl">Talk to the Maxton team.</h1>
          <p className="mt-5 text-white/75 max-w-lg text-base md:text-lg">
            For partnerships, fleet sales, press or general inquiries — we usually respond within 2 business hours.
          </p>
        </div>
      </section>
      <ContactSection />
    </>
  );
}
