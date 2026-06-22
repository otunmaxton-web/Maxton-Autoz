import Hero from "@/components/Hero";
import Marquee from "@/components/Marquee";
import Services from "@/components/Services";
import HowItWorks from "@/components/HowItWorks";
import WhyMaxton from "@/components/WhyMaxton";
import Stats from "@/components/Stats";
import Founder from "@/components/Founder";
import Membership from "@/components/Membership";
import BecomeProTeaser from "@/components/BecomeProTeaser";
import Testimonials from "@/components/Testimonials";
import Coverage from "@/components/Coverage";
import Faq from "@/components/Faq";
import ContactSection from "@/components/ContactSection";
import DownloadCta from "@/components/DownloadCta";

export default function Home() {
  return (
    <>
      <Hero />
      <Marquee />
      <Services />
      <HowItWorks />
      <WhyMaxton />
      <Stats />
      <Founder />
      <Membership />
      <BecomeProTeaser />
      <Testimonials />
      <Coverage />
      <Faq />
      <ContactSection />
      <DownloadCta />
    </>
  );
}
