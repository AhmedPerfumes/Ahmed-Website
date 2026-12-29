import { withStaticPageSeo } from "@/utlis/seoHelper";
import React from "react";
import Header14 from "@/components/headers/Header14";
import Footer14 from "@/components/footers/Footer14";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import CityWalk from "@/components/campagin/Citywalk";

async function getLegacyMetadata({ params }) {
  const { locale } = params;
  const isArabic = locale === "ar";
  const baseUrl = process.env.NEXT_PUBLIC_DEFAULT_ORIGIN || "https://ae.ahmedalmaghribi.com";

  const canonicalUrl = `${baseUrl}/${locale}/sale`;

  return {
    metadataBase: new URL(baseUrl),

    title: isArabic
      ? "تخفيضات العطور الشتوية في الإمارات | اشترِ عطرك أونلاين اليوم"
      : "Winter Fragrance Sale in UAE | Buy Perfume Online Today",

    description: isArabic
      ? "اكتشف خصومات حصرية مع عروض عطور أحمد المغربي الشتوية في الإمارات. اشترِ العطور أونلاين ووفّر أكثر على أفخم العطور العربية."
      : "Discover exclusive discounts with Ahmed Al Maghribi’s winter perfume sale in UAE. Buy perfumes online and save big on luxury Arabic fragrances.",

    icons: {
      icon: '/assets/images/ahmed-favicon.png',
    },

    alternates: {
      canonical: canonicalUrl,

      languages: {
        en: `${baseUrl}/en/sale`,
        ar: `${baseUrl}/ar/sale`,
        "x-default": `${baseUrl}/en/sale`,
      },
    },
  };
}

export const generateMetadata = withStaticPageSeo(
  { pageKey: "sale", path: "/sale" },
  getLegacyMetadata
);

const Citywalk = () => {
  return (
    <div className="page-wrapper pt-0 min-vh-100 d-flex flex-column">
      {/* Navigation Header */}
      <Header14 />

      {/* Main Content Area */}
      <main className="flex-grow-1">
        <CityWalk />
      </main>

      {/* Responsive Footer Strategy */}
      <footer>
        {/* Desktop Footer */}
        <section className="d-none d-lg-block border-top">
          <Footer14 />
        </section>

        {/* Mobile Footer */}
        <section className="d-block d-lg-none bg-dark pt-5 pb-4">
          <div className="container">
            <div className="MobileFooter">
              <MobileFooter2 />
            </div>
          </div>
        </section>
      </footer>
    </div>
  );
}

export default Citywalk;
