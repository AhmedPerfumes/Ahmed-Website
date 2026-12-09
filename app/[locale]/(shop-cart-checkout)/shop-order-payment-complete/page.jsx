import Footer14 from "@/components/footers/Footer14";
import Header14 from "@/components/headers/Header14";
import ChectoutSteps from "@/components/shopCartandCheckout/ChectoutSteps";
import OrderPaymentCompleted from "@/components/shopCartandCheckout/OrderPaymentCompleted";
import MobileFooter2 from "@/components/footers/MobileFooter2";
import React from "react";
import { headers } from "next/headers";

export const metadata = {
  title: "Order Confirmation | Ahmed Al Maghribi Perfumes",
  description: "Order Confirmation - Ahmed Al Maghribi Perfumes.",
  icons: {
    icon: "/assets/images/ahmed-favicon.png",
  },
  robots: {
    index: false,
    follow: false,
  },
};

function getRequestOrigin() {
  const headersList = headers();
  const host = headersList.get("host") || process.env.NEXT_PUBLIC_DEFAULT_ORIGIN;
  const protocol = headersList.get("x-forwarded-proto") || "https";
  return `${protocol}://${host}`;
}

async function getOrderDetails(order_id) {
  const origin = getRequestOrigin();
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}api/orderDetails`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin: origin,
    },
    body: JSON.stringify({
      order_number: order_id,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Network response was not ok");
  }

  return response.json();
}

export default async function ShopOrderPaymentComplete({ params, searchParams }) {
  const locale = params?.locale || "en";
  const isRtl = locale === "ar";
  const { q } = searchParams || {};

  let orderCode = null;
  if (q) {
    try {
      orderCode = atob(q);
    } catch {
      orderCode = q;
    }
  }

  let data = null;
  if (orderCode) {
    try {
      data = await getOrderDetails(orderCode);
    } catch {
      data = null;
    }
  }

  return (
    <>
      <Header14 />
      <main className="checkout-page-surface" dir={isRtl ? "rtl" : "ltr"}>
        <div className="checkout-header-spacer" />
        <section className="shop-checkout container checkout-shell">
          <header className="checkout-hero">
            <h1 className="page-title">
              {isRtl ? "تأكيد الطلب" : "Order confirmation"}
            </h1>
            <div className="checkout-hero__steps">
              <ChectoutSteps />
            </div>
          </header>

          <OrderPaymentCompleted orderDetails={data} initialOrderCode={orderCode} />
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
