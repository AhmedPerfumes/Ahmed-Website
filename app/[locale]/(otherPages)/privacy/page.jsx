import { buildStaticPageMetadata } from "@/utlis/seoHelper";
import Footer14 from '@/components/footers/Footer14'
import MobileFooter2 from '@/components/footers/MobileFooter2'
import Header14 from '@/components/headers/Header14'
import Privacy from '@/components/otherPages/Privacy'
import React from 'react';

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || "en";

  return buildStaticPageMetadata({
    pageKey: "privacy",
    locale,
    path: "/privacy",
    defaultTitle: "Buy Best Perfumes Online | Ahmed Al Maghribi Perfumes",
    defaultDesc: "Buy Best Perfumes Online Ahmed Al Maghribi Perfumes.",
  });
}

export default function PrivacyPolicy() {
  return (
      <div style={{
          backgroundImage: `url(/assets/background-ivory.webp)`,
        }}>
          <Header14/>
        <Privacy/>
        <section className="d-none d-lg-block" style={{ height: "100%" }}>
        <Footer14 />
      </section>
      <section className="d-sm-block d-md-none bg-dark pt-5  ">
        <div className="MobileFooter">
          <MobileFooter2/>
        </div>
      </section>
        
    </div>
  )
}
