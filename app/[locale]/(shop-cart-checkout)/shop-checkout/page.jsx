import Footer14 from "@/components/footers/Footer14";
import Header14 from "@/components/headers/Header14";
import Checkout from "@/components/shopCartandCheckout/Checkout";
import ChectoutSteps from "@/components/shopCartandCheckout/ChectoutSteps";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import React from "react";

export const metadata = {
  title: "Checkout | Ahmed Al Maghribi Perfumes",
  description: "Checkout - Ahmed Al Maghribi Perfumes.",
  icons: {
    icon: "/assets/images/ahmed-favicon.png",
  },
};

export default function ShopCheckoutPage({ params }) {
  const locale = params?.locale || "en";
  const isRtl = locale === "ar";

  return (
    <>
      <Header14 />
      <main className="checkout-page-surface" dir={isRtl ? "rtl" : "ltr"}>
        <div className="checkout-header-spacer" />
        <section className="shop-checkout container checkout-shell">
          <header className="checkout-hero">
            <h1 className="page-title">{isRtl ? "إتمام الطلب" : "Checkout"}</h1>
            <div className="checkout-hero__steps">
              <ChectoutSteps />
            </div>
          </header>

          <Checkout />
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
