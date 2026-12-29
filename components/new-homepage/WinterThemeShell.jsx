"use client";

import React, { useEffect } from "react";
import Image from "next/image";
import WinterSnowflakes from "./WinterSnowflakes";
import { useWinterTheme } from "@/utils/winterTheme";
import "./winter-theme.css";

/**
 * Activates the global `winter-homepage` root class, winter backdrop, and
 * falling snowflakes while mounted on the Homepage during the active Winter
 * schedule. Automatically reverts to the original ivory backdrop on expiry.
 */
export default function WinterThemeShell({ children }) {
  const isWinterTheme = useWinterTheme();

  useEffect(() => {
    const root = document.documentElement;
    const body = document.body;

    if (isWinterTheme) {
      root.classList.add("winter-homepage");
      body.classList.add("winter-homepage");
    } else {
      root.classList.remove("winter-homepage");
      body.classList.remove("winter-homepage");
    }

    return () => {
      root.classList.remove("winter-homepage");
      body.classList.remove("winter-homepage");
    };
  }, [isWinterTheme]);

  return (
    <div
      className={isWinterTheme ? "winter-homepage-root" : undefined}
      style={{ position: "relative", minHeight: "100vh" }}
    >
      {isWinterTheme ? (
        <>
          <div
            className="winter-homepage-backdrop"
            style={{
              position: "fixed",
              inset: 0,
              zIndex: -1,
              pointerEvents: "none",
            }}
          />
          <WinterSnowflakes />
        </>
      ) : (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: -1,
            pointerEvents: "none",
          }}
        >
          <Image
            src="/assets/background-ivory.webp"
            alt=""
            fill
            sizes="100vw"
            style={{ objectFit: "cover" }}
            loading="lazy"
          />
        </div>
      )}
      {children}
    </div>
  );
}
