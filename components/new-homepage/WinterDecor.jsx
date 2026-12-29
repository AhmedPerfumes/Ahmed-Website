"use client";

import React from "react";

/**
 * Desktop Header Winter Artwork:
 * Subtle, airy snow-capped winter mountain panorama softly fading behind the
 * header corners so the center logo, selectors, and tools remain crisp and clean.
 */
export function WinterHeaderMountains({ className = "winter-header-artwork" }) {
  return (
    <div className={className} aria-hidden="true">
      <img
        src="/assets/images/winter/winter-mountains-light.webp"
        alt=""
        loading="eager"
        className="winter-header-mountains-simple"
      />
    </div>
  );
}

/**
 * Compact winter artwork for Mobile Header & Product Card backdrops.
 * Supports light frosted mountains/skyline or nocturnal arctic skyline.
 */
export function WinterCompactMountains({
  className = "",
  variant = "light",
  artwork = "skyline",
}) {
  const src =
    variant === "dark"
      ? "/assets/images/winter/winter-mountains-night.webp"
      : artwork === "mountains"
      ? "/assets/images/winter/winter-mountains-light.webp"
      : "/assets/images/winter/winter-header-skyline.webp";

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      aria-hidden="true"
      className={`winter-artwork-img ${className}`}
    />
  );
}

/**
 * Full-width painted winter panorama for section transitions, hero horizon,
 * mega-menu, and arctic midnight footer.
 * - `variant="dark"`: Moonlit mountains + frosted UAE skyline (`winter-mountains-night.webp`)
 * - `variant="light"` + `artwork="skyline"`: Winter UAE skyline + mountains (`winter-header-skyline.webp`)
 * - `variant="light"` + `artwork="mountains"`: Snow-capped alpine peaks (`winter-mountains-light.webp`)
 */
export function WinterMountainHorizon({
  className = "",
  variant = "light",
  artwork = "mountains",
  withStars = false,
}) {
  const src =
    variant === "dark"
      ? "/assets/images/winter/winter-mountains-night.webp"
      : artwork === "skyline"
      ? "/assets/images/winter/winter-header-skyline.webp"
      : "/assets/images/winter/winter-mountains-light.webp";

  return (
    <div
      className={`winter-horizon-wrap ${withStars ? "winter-horizon-wrap--stars" : ""} ${className}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        loading="lazy"
        className="winter-horizon-img"
      />
    </div>
  );
}

/**
 * Delicate frosted ice-crystal corner ornament for framed banners & cards.
 */
export function WinterFrostCornerOrnament({ className = "", color = "#9ec8ed" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 84 84"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M12 10 L12 34 M12 10 L36 10 M12 10 L26 24"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M28 18v12M22 24h12M23.8 19.8l8.4 8.4M32.2 19.8l-8.4 8.4"
        stroke={color}
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.85"
      />
      <circle cx="48" cy="14" r="1.5" fill={color} opacity="0.65" />
      <circle cx="15" cy="48" r="1.5" fill={color} opacity="0.65" />
      <circle cx="38" cy="36" r="1.1" fill={color} opacity="0.5" />
    </svg>
  );
}
