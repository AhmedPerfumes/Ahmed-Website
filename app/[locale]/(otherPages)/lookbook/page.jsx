import { buildStaticPageMetadata } from "@/utlis/seoHelper";
import Footer1 from "@/components/footers/Footer1";

import Header1 from "@/components/headers/Header1";
import Lookbook from "@/components/otherPages/Lookbook";
import React from "react";

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || "en";

  return buildStaticPageMetadata({
    pageKey: "lookbook",
    locale,
    path: "/lookbook",
    defaultTitle: "Lookbook || Uomo eCommerce React Nextjs Template",
    defaultDesc: "Uomo eCommerce React Nextjs Template",
  });
}
export default function LookbookPage() {
  return (
    <>
      <Header1 />
      <main className="page-wrapper">
        <div className="mb-4 pb-4"></div>
        <Lookbook />
      </main>

      <div className="mb-5 pb-xl-5"></div>
      <Footer1 />
    </>
  );
}
