"use client";

import React from "react";
import he from "he";
import { useBogoCampaigns, getBadgeInfoForProduct } from "@/utils/bogo";
import { useUaeTheme } from "@/utils/uaeTheme";

/**
 * Small Buy X Get Y / Free Gift Eligible badge for product tiles (related / family sliders).
 * Suppresses noisy badges across 200+ items on site-wide Buy pools while highlighting
 * eligible Free Gift reward items (e.g. Online Exclusives).
 */
export default function BogoBadge({ productId, stacked = false, getLabel }) {
  const campaigns = useBogoCampaigns();
  const badgeInfo = getBadgeInfoForProduct(campaigns, productId);
  const isUaeTheme = useUaeTheme();

  if (!badgeInfo) return null;

  const { campaign, role } = badgeInfo;
  const isArabicDoc =
    typeof document !== "undefined" &&
    document.documentElement?.dir === "rtl";

  const labelText =
    role === "free_gift"
      ? isArabicDoc
        ? "هدية مجانية مع العرض"
        : "Free Gift Eligible"
      : campaign.name
      ? he.decode(campaign.name)
      : (getLabel || ((b, g) => `Buy ${b} Get ${g} Free`))(
          Number(campaign.buy_quantity) || 1,
          Number(campaign.get_quantity) || 1
        );

  if (isUaeTheme) {
    return (
      <div
        className="product-label label--bogo"
        style={{
          top: stacked ? "38px" : undefined,
          pointerEvents: "none",
        }}
      >
        {labelText}
      </div>
    );
  }

  return (
    <div
      style={{
        position: "absolute",
        top: stacked ? "36px" : "8px",
        insetInlineStart: "8px",
        zIndex: 3,
        maxWidth: "calc(100% - 16px)",
        backgroundColor: "#E5C158",
        color: "#1F1A12",
        padding: "3px 8px",
        borderRadius: "3px",
        fontSize: "0.625rem",
        fontWeight: 700,
        lineHeight: 1.4,
        pointerEvents: "none",
      }}
    >
      {labelText}
    </div>
  );
}
