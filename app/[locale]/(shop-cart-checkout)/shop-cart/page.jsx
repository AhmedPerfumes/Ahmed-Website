import Footer14 from "@/components/footers/Footer14";
import Header14 from "@/components/headers/Header14";
import Cart from "@/components/shopCartandCheckout/Cart";
import ChectoutSteps from "@/components/shopCartandCheckout/ChectoutSteps";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import React from "react";

export const metadata = {
  title: "Shopping Bag | Ahmed Al Maghribi Perfumes",
  description: "Shopping Bag - Ahmed Al Maghribi Perfumes.",
  icons: {
    icon: "/assets/images/ahmed-favicon.png",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function ShopCartPage({ params }) {
  const locale = params?.locale || "en";
  const isRtl = locale === "ar";

  return (
    <>
      <Header14 />
      <main className="checkout-page-surface" dir={isRtl ? "rtl" : "ltr"}>
        <div className="checkout-header-spacer" />
        <section className="shop-checkout container checkout-shell">
          <header className="checkout-hero">
            <h1 className="page-title">{isRtl ? "حقيبة التسوق" : "Shopping bag"}</h1>
            <div className="checkout-hero__steps">
              <ChectoutSteps />
            </div>
          </header>

          <Cart />
        </section>
      </main>
      <section className="d-none d-lg-block" style={{ height: "100%" }}>
        <Footer14 />
      </section>
      <section className="d-sm-block d-md-none bg-dark pt-5">
        <div className="MobileFooter">
          <MobileFooter2 />
        </div>
      </section>
    </>
  );
}
