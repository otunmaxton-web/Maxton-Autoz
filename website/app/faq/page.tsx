import Faq from "@/components/Faq";

export default function FaqPage() {
  return (
    <>
      <section className="bg-navy text-white">
        <div className="container-page py-16 md:py-24">
          <span className="eyebrow-light">• Help center</span>
          <h1 className="h1 mt-3 text-white max-w-2xl">Frequently asked questions.</h1>
          <p className="mt-5 text-white/75 max-w-lg text-base md:text-lg">
            Quick answers to the questions we hear most often. Can&rsquo;t find what you&rsquo;re looking for? <a className="underline font-bold text-white" href="/contact">Reach our team</a>.
          </p>
        </div>
      </section>
      <Faq />
    </>
  );
}
