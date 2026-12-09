"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { openCart } from "@/utlis/openCart";

const CheckDoneIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const steps = [
  {
    id: 1,
    href: "/shop-cart",
    title: "Bag",
    titleAr: "الحقيبة",
  },
  {
    id: 2,
    href: "/shop-checkout",
    title: "Checkout",
    titleAr: "الدفع",
  },
  {
    id: 3,
    href: "/shop-order-complete",
    title: "Confirmation",
    titleAr: "التأكيد",
  },
];

export default function ChectoutSteps() {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [activePathIndex, setactivePathIndex] = useState(0);
  const pathname = usePathname();

  useEffect(() => {
    const currentSegment = "/" + (pathname.split("/")[2] || "");
    const activeTabIndex = steps.findIndex((elm) => {
      if (elm.id === 3) {
        return (
          currentSegment === "/shop-order-complete" ||
          currentSegment === "/shop-order-payment-complete"
        );
      }
      return elm.href === currentSegment;
    });
    setactivePathIndex(activeTabIndex !== -1 ? activeTabIndex : 0);
  }, [pathname]);

  return (
    <nav className="checkout-steps" aria-label={isRtl ? "مراحل الطلب" : "Checkout steps"}>
      {steps.map((elm, i) => {
        const isCompleted = activePathIndex > i;
        const isActive = activePathIndex === i;
        return (
          <div key={elm.id} className="checkout-steps__segment">
            {i > 0 && (
              <span
                className={`checkout-steps__connector${activePathIndex >= i ? " is-filled" : ""}`}
                aria-hidden="true"
              />
            )}
            <Link
              href={elm.id === 3 || (elm.id === 2 && activePathIndex === 1) ? "#" : `/${locale}${elm.href}`}
              aria-current={isActive ? "step" : undefined}
              onClick={(e) => {
                if (elm.id === 3 || (elm.id === 2 && activePathIndex === 1)) {
                  e.preventDefault();
                  return;
                }
                // When already on Checkout, open the Cart Drawer aside instead of redirecting away to /shop-cart
                if (elm.id === 1 && activePathIndex === 1) {
                  e.preventDefault();
                  openCart();
                }
              }}
              className={`checkout-steps__item${isActive ? " active" : ""}${
                isCompleted ? " completed" : ""
              }`}
            >
              <span className="checkout-steps__icon-wrap">
                {isCompleted ? <CheckDoneIcon /> : <span>{elm.id}</span>}
              </span>
              <span className="checkout-steps__item-title">
                <span>{isRtl ? elm.titleAr : elm.title}</span>
              </span>
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
