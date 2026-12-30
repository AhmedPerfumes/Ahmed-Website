import { buildStaticPageMetadata } from "@/utlis/seoHelper";
import Footer14 from "@/components/footers/Footer14";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import Header14 from "@/components/headers/Header14";
import NationalDayTerms from "@/components/otherPages/NationalDayTerms";
import React from "react";

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || "en";
  const isArabic = locale === "ar";

  return buildStaticPageMetadata({
    pageKey: "national-day-terms",
    locale,
    path: "/national-day-terms",
    defaultTitle: isArabic
      ? "الخصومات والعروض – الشروط والأحكام | عطور أحمد المغربي"
      : "Discounts & Offers – Terms & Conditions | Ahmed Al Maghribi Perfumes",
    defaultDesc: isArabic
      ? "الشروط والأحكام لعروض وخصومات عطور أحمد المغربي: تخفيضات تل مرعب بخصم 25% ثابت على منتجات مختارة وعرض اشترِ 2 واحصل على 1 مجاناً مع اختيار الهدية المجانية من سلة التسوق."
      : "Terms & Conditions for Ahmed Al Maghribi Perfumes Discounts & Offers: Moreeb Sale flat 25% off on selected products and Buy 2, Get 1 Free with complimentary gift selection from the Cart.",
  });
}

function NationalDayTermsPage() {
    return (
        <div
            style={{
                backgroundImage: `url(/assets/background-ivory.webp)`,
            }}
        >
            <Header14 />
            <NationalDayTerms />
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

export default NationalDayTermsPage;
