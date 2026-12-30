"use client";
import React from "react";
import "./MoreebBanner.css";

/**
 * Animated Moreeb Dune Festival overlay for the Sale hero banner.
 * Drives a lifted GMC Sierra AT4X pickup smoothly along the banner edges
 * and corners with warm amber headlights and trailing desert sand.
 */
export default function MoreebBannerOverlay({ locale = "en", isMobile = false }) {
  const isArabic = locale === "ar";

  return (
    <div className="moreeb-stage" dir="ltr" aria-hidden="true">
      <div className="moreeb-horizon-glow" />
      <div className="moreeb-perimeter-track" />

      <div
        className={`moreeb-car-mover${isMobile ? " moreeb-car-mover--mobile" : ""}`}
      >
        <div className="moreeb-car-rig">
          <div className="moreeb-dust-trail">
            <span className="moreeb-dust-puff moreeb-dust-puff--1" />
            <span className="moreeb-dust-puff moreeb-dust-puff--2" />
            <span className="moreeb-dust-puff moreeb-dust-puff--3" />
            <span className="moreeb-dust-puff moreeb-dust-puff--4" />
            <span className="moreeb-dust-puff moreeb-dust-puff--5" />
            <span className="moreeb-sand-speck moreeb-sand-speck--1" />
            <span className="moreeb-sand-speck moreeb-sand-speck--2" />
            <span className="moreeb-sand-speck moreeb-sand-speck--3" />
            <span className="moreeb-sand-speck moreeb-sand-speck--4" />
            <span className="moreeb-sand-speck moreeb-sand-speck--5" />
            <span className="moreeb-sand-speck moreeb-sand-speck--6" />
          </div>

          <div className="moreeb-dust-front">
            <span className="moreeb-dust-puff moreeb-dust-puff--front" />
          </div>

          <div className="moreeb-headlight-beam" />
          <div className="moreeb-roof-glow" />

          <img
            src="/assets/images/campaign/moreeb-desert-car.webp"
            alt=""
            className="moreeb-car-img"
            loading="eager"
            decoding="async"
          />
        </div>
      </div>

      <div
        className={`moreeb-edition-badge${isArabic ? " moreeb-edition-badge--ar" : ""}`}
        dir={isArabic ? "rtl" : "ltr"}
      >
        <span className="moreeb-edition-badge__dot" />
        <svg
          width="14"
          height="10"
          viewBox="0 0 24 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M1 14L8.5 4.5L13.5 10.5L17 6.5L23 14H1Z"
            stroke="#f5b95b"
            strokeWidth="1.6"
            strokeLinejoin="round"
            fill="rgba(245, 185, 91, 0.18)"
          />
        </svg>
        <span>{isArabic ? "تخفيضات تل مرعب" : "Moreeb Dune Sale"}</span>
      </div>
    </div>
  );
}
