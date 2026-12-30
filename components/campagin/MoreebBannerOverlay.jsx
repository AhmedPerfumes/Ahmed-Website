"use client";
import React from "react";
import "./MoreebBanner.css";

/**
 * Animated Moreeb Dune Festival overlay for the Sale hero banner.
 * Drives a lifted GMC Sierra AT4X pickup smoothly along the banner edges
 * and corners with warm amber headlights and trailing desert sand.
 */
export default function MoreebBannerOverlay({ isMobile = false }) {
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
    </div>
  );
}
