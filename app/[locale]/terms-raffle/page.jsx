import { buildStaticPageMetadata } from "@/utlis/seoHelper";
import Footer14 from "@/components/footers/Footer14";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import Header14 from "@/components/headers/Header14";
import TermsRaffle from "@/components/otherPages/TermsRaffle";
import React from "react";

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || "en";

  return buildStaticPageMetadata({
    pageKey: "terms-raffle",
    locale,
    path: "/terms-raffle",
    defaultTitle: "Buy Best Perfumes Online | Ahmed Al Maghribi Perfumes",
    defaultDesc: "Buy Best Perfumes Online Ahmed Al Maghribi Perfumes.",
  });
}

function Tnc() {
    return (
        <div
            style={{
                backgroundImage: `url(/assets/background-ivory.webp)`,
            }}
        >
            <Header14 />
            <TermsRaffle />
            <section className="d-none d-lg-block" style={{ height: "100%" }}>
                <Footer14 />
            </section>
            <section className="d-sm-block d-md-none bg-dark pt-5  ">
                <div className="MobileFooter">
                    <MobileFooter2 />
                </div>
            </section>
        </div>
    );
}

export default Tnc;
