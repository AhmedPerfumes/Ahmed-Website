"use client";

import React, { useEffect, useMemo, useState } from "react";
import he from "he";
import { useLocale, useTranslations } from "next-intl";
import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import {
  useBogoCampaigns,
  loadBogoCampaigns,
  getBogoProgress,
  getAvailableBogoGiftStock,
  isBogoCampaignSkipped,
  markBogoCampaignSkipped,
  isPreBookItem,
} from "@/utils/bogo";
import BogoGiftPickerModal from "@/components/common/BogoGiftPickerModal";

const getGiftThumb = (item) => {
  if (!item) return "/assets/images/ahmed-favicon.png";
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");
  if (item.image) {
    return /^https?:\/\//i.test(item.image)
      ? item.image
      : `${base}storage/${String(item.image).replace(/^\/+/, "")}`;
  }
  return "/assets/images/ahmed-favicon.png";
};

/**
 * Editorial Buy X Get Y progress & complimentary fragrance selector.
 * Designed to blend seamlessly into CartDrawer, Cart Page, and Checkout.
 */
export default function BogoProgress({
  className = "",
  hiddenUnlockedCampaigns = [],
  hideGiftPickerCta = false,
  variant = "default",
}) {
  const t = useTranslations();
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { cartProducts, setCartProducts } = useContextElement();
  const { currency } = useMenu();
  const currencySymbol = currency?.symbol || "AED";

  const campaigns = useBogoCampaigns();
  const [campaignsReady, setCampaignsReady] = useState(false);
  const [activePickerCampaignSlug, setActivePickerCampaignSlug] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadBogoCampaigns({ forceRefresh: false }).finally(() => {
      if (mounted) setCampaignsReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [campaigns.length]);

  const allProgress = useMemo(
    () => getBogoProgress(campaigns, cartProducts),
    [campaigns, cartProducts]
  );

  // Global cart sanitizer for BOGO Gift-Pool items
  useEffect(() => {
    if (!campaignsReady || !Array.isArray(cartProducts) || cartProducts.length === 0) {
      return;
    }

    const hasPreBook = cartProducts.some(isPreBookItem);
    const campaignMap = new Map(
      (campaigns || []).map((c) => [String(c.campaign), c])
    );

    let mutated = false;
    const remainingBudgetByCampaign = new Map();
    for (const p of allProgress) {
      if (p.isGiftPoolMode) {
        remainingBudgetByCampaign.set(String(p.campaign), p.freeQty);
      }
    }

    let nextCart = [];

    for (const item of cartProducts) {
      if (!item?.is_gift || item?.type !== "bogo") {
        nextCart.push(item);
        continue;
      }

      if (hasPreBook) {
        mutated = true;
        continue;
      }

      const campSlug = String(item.campaign || "");
      const camp = campaignMap.get(campSlug);
      if (
        !camp ||
        !camp.isGiftPoolMode ||
        !camp.freeProductIdSet?.has(String(item.product_id))
      ) {
        mutated = true;
        continue;
      }

      const budgetLeft = remainingBudgetByCampaign.get(campSlug) ?? 0;
      if (budgetLeft <= 0) {
        mutated = true;
        continue;
      }

      const poolProd = (camp.explicitFreeProducts || []).find(
        (fp) => String(fp.product_id) === String(item.product_id)
      );
      if (!poolProd) {
        mutated = true;
        continue;
      }

      const baseAvail = getAvailableBogoGiftStock(poolProd, cartProducts, campSlug);
      const alreadyKeptSameSku = nextCart.reduce(
        (sum, kept) =>
          kept?.is_gift &&
          kept?.type === "bogo" &&
          kept?.campaign === campSlug &&
          String(kept.product_id) === String(item.product_id)
            ? sum + (Number(kept.quantity) || 0)
            : sum,
        0
      );
      const skuStockLeft = Math.max(0, baseAvail - alreadyKeptSameSku);

      const currentQty = Math.max(0, Number(item.quantity) || 0);
      const clampedQty = Math.min(currentQty, budgetLeft, skuStockLeft);

      if (clampedQty <= 0) {
        mutated = true;
        continue;
      }

      remainingBudgetByCampaign.set(campSlug, budgetLeft - clampedQty);

      if (clampedQty !== currentQty) {
        mutated = true;
        nextCart.push({ ...item, quantity: clampedQty });
      } else {
        nextCart.push(item);
      }
    }

    // Single-SKU convenience: auto-add if only 1 in-stock gift exists in pool
    if (!mutated && !hasPreBook) {
      for (const p of allProgress) {
        if (
          p.isGiftPoolMode &&
          p.unlocked &&
          p.freeQty > 0 &&
          p.selectedGiftQty === 0 &&
          !isBogoCampaignSkipped(p.campaign)
        ) {
          const inStockOptions = (p.campaignObj?.explicitFreeProducts || []).filter(
            (fp) => getAvailableBogoGiftStock(fp, nextCart, p.campaign) > 0
          );
          if (inStockOptions.length === 1) {
            const singleGift = inStockOptions[0];
            const avail = getAvailableBogoGiftStock(singleGift, nextCart, p.campaign);
            const autoQty = Math.min(p.freeQty, avail);
            if (autoQty > 0) {
              mutated = true;
              nextCart = [
                ...nextCart,
                {
                  ...singleGift,
                  price: 0,
                  original_price: Number(
                    singleGift.original_price ?? singleGift.price ?? 0
                  ),
                  quantity: autoQty,
                  is_gift: true,
                  type: "bogo",
                  campaign: p.campaign,
                },
              ];
            }
          }
        }
      }
    }

    if (mutated) {
      setCartProducts(nextCart);
    }
  }, [campaignsReady, campaigns, cartProducts, allProgress, setCartProducts]);

  const visibleProgress = useMemo(
    () =>
      allProgress.filter(
        (p) => !(p.unlocked && hiddenUnlockedCampaigns.includes(p.campaign))
      ),
    [allProgress, hiddenUnlockedCampaigns]
  );

  const activePickerProgress = useMemo(
    () =>
      allProgress.find(
        (p) => p.campaign === activePickerCampaignSlug && p.isGiftPoolMode
      ) || null,
    [allProgress, activePickerCampaignSlug]
  );

  const handleRemoveSelectedGift = (campaignSlug, productId) => {
    markBogoCampaignSkipped(campaignSlug, true);
    setCartProducts((prev) =>
      prev.filter(
        (item) =>
          !(
            item?.is_gift &&
            item?.type === "bogo" &&
            item?.campaign === campaignSlug &&
            String(item.product_id) === String(productId)
          )
      )
    );
  };

  if (!visibleProgress.length && !activePickerProgress) return null;

  return (
    <div
      className={`bogo-progress bogo-ui-sans ${className}`}
      dir={isArabic ? "rtl" : "ltr"}
      style={{ textTransform: "none" }}
    >
      {visibleProgress.map((p) => {
        const titleText = p.name
          ? he.decode(p.name)
          : t("Buy {buy} Get {get} Free", {
              buy: p.displayBuyQty,
              get: p.get,
            });

        const allPicked =
          p.isGiftPoolMode && p.selectedGiftQty >= p.freeQty && p.freeQty > 0;

        // ── 1. LOCKED PROGRESS STATE ────────────────────────────────────
        if (!p.unlocked) {
          if (variant === "foc") {
            return (
              <div key={p.campaign} className="foc-strip foc-strip--locked">
                <div className="foc-locked-row">
                  <div className="foc-gift-icon">🎁</div>
                  <div className="foc-locked-text">
                    <strong>{titleText}</strong> —{" "}
                    {p.isGiftPoolMode
                      ? t("Add {count} more to unlock your free gift", {
                          count: p.needed,
                        })
                      : t("Add {count} more to get your free item", {
                          count: p.needed,
                        })}
                  </div>
                </div>
                <div className="foc-progress-track">
                  <div
                    className="foc-progress-bar"
                    style={{ width: `${p.percent}%` }}
                  />
                </div>
              </div>
            );
          }

          return (
            <div
              key={p.campaign}
              className="mb-2"
              style={{
                border: "1px solid #ded9cf",
                background: "#faf9f7",
                borderRadius: "3px",
                padding: "11px 13px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  marginBottom: "4px",
                }}
              >
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    color: "#141210",
                  }}
                >
                  {titleText}
                </span>
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 700,
                    color: "#141210",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {p.qty} / {p.buy}
                </span>
              </div>

              <p
                style={{
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#292524",
                  margin: "0 0 9px",
                  lineHeight: 1.45,
                  textAlign: isArabic ? "right" : "left",
                }}
              >
                {p.isGiftPoolMode
                  ? t("Add {count} more to unlock your free gift", {
                      count: p.needed,
                    })
                  : t("Add {count} more to get your free item", {
                      count: p.needed,
                    })}
              </p>

              <div
                role="progressbar"
                aria-label={titleText}
                aria-valuenow={Math.round(p.percent)}
                aria-valuemin={0}
                aria-valuemax={100}
                style={{
                  height: "3.5px",
                  borderRadius: "2px",
                  backgroundColor: "#e2ddd3",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${p.percent}%`,
                    height: "100%",
                    background: "#a67b30",
                    transition: "width 0.35s ease",
                  }}
                />
              </div>
            </div>
          );
        }

        // ── 2. UNLOCKED LEGACY IN-CART DEDUCTION ────────────────────────
        if (!p.isGiftPoolMode) {
          return (
            <div
              key={p.campaign}
              className="mb-2"
              style={{
                border: "1px solid #dfd8ca",
                background: "#faf9f7",
                borderRadius: "2px",
                padding: "9px 12px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
              }}
            >
              <span
                style={{
                  fontSize: "12px",
                  color: "#171412",
                  fontWeight: 500,
                }}
              >
                {t("Free item unlocked! It is applied at checkout")}
              </span>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#8a6422",
                }}
              >
                {isArabic ? "مُفعّل" : "Applied"}
              </span>
            </div>
          );
        }

        // ── 3. UNLOCKED GIFT-POOL MODE (Side Cart & Cart Page) ──────────
        return (
          <div
            key={p.campaign}
            className="mb-2"
            style={{
              border: "1px solid #dfd8ca",
              background: "#faf9f7",
              borderRadius: "2px",
              padding: "10px 12px",
            }}
          >
            {/* Header line — shown cleanly without duplicate pills or emojis */}
            {(!allPicked || p.selectedGiftItems.length === 0) && (
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: "8px",
                  marginBottom: p.selectedGiftItems.length > 0 ? "8px" : "8px",
                }}
              >
                <span
                  style={{
                    fontSize: "13px",
                    fontWeight: 700,
                    color: "#141210",
                  }}
                >
                  {isArabic
                    ? "لديك هدية عطر مجانية متاحة"
                    : "Complimentary fragrance unlocked"}
                </span>
                {p.freeQty > 1 && (
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#141210",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {p.selectedGiftQty} / {p.freeQty}
                  </span>
                )}
              </div>
            )}

            {/* Selected Gift Item Rows */}
            {p.selectedGiftItems.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  marginBottom: !allPicked && !hideGiftPickerCta ? "8px" : 0,
                }}
              >
                {p.selectedGiftItems.map((giftItem) => {
                  const giftTitle = he.decode(
                    (isArabic && giftItem.product_name_ar
                      ? giftItem.product_name_ar
                      : giftItem.product_name) || ""
                  );
                  const origVal =
                    Number(giftItem.original_price ?? 0) *
                    (Number(giftItem.quantity) || 1);

                  return (
                    <div
                      key={`bogo-sel-${p.campaign}-${giftItem.product_id}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getGiftThumb(giftItem)}
                        alt={giftTitle}
                        style={{
                          width: "36px",
                          height: "40px",
                          objectFit: "contain",
                          background: "#ffffff",
                          border: "1px solid #e6e2da",
                          padding: "2px",
                          flexShrink: 0,
                        }}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/assets/images/ahmed-favicon.png";
                        }}
                      />

                      <div
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: isArabic ? "right" : "left",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "13px",
                            fontWeight: 700,
                            color: "#141210",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {giftTitle}
                          {Number(giftItem.quantity) > 1
                            ? ` ×${giftItem.quantity}`
                            : ""}
                        </div>
                        <div
                          style={{
                            fontSize: "12px",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <span style={{ color: "#855f1e", fontWeight: 700 }}>
                            {isArabic ? "هدية مجانية" : "Complimentary"}
                          </span>
                          {origVal > 0 && (
                            <span
                              style={{
                                color: "#6b7280",
                                textDecoration: "line-through",
                              }}
                            >
                              {origVal.toFixed(2)} {currencySymbol}
                            </span>
                          )}
                        </div>
                      </div>

                      {!hideGiftPickerCta && (
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            flexShrink: 0,
                          }}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setActivePickerCampaignSlug(p.campaign)
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#171412",
                              fontSize: "11px",
                              textDecoration: "underline",
                              textUnderlineOffset: "3px",
                              padding: "2px 0",
                              cursor: "pointer",
                            }}
                          >
                            {isArabic ? "تغيير" : "Change"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveSelectedGift(
                                p.campaign,
                                giftItem.product_id
                              )
                            }
                            aria-label={
                              isArabic
                                ? `إزالة ${giftTitle}`
                                : `Remove ${giftTitle}`
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#78716c",
                              fontSize: "14px",
                              lineHeight: 1,
                              padding: "2px 4px",
                              cursor: "pointer",
                            }}
                          >
                            ×
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Primary CTA button — shown only when user still has unpicked complimentary slot(s) */}
            {!allPicked && !hideGiftPickerCta && (
              <button
                type="button"
                onClick={() => setActivePickerCampaignSlug(p.campaign)}
                style={{
                  width: "100%",
                  height: "38px",
                  borderRadius: "2px",
                  border: "1px solid #141210",
                  background: "#141210",
                  color: "#ffffff",
                  fontSize: "11.5px",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <span>
                  {p.selectedGiftQty > 0
                    ? isArabic
                      ? `اختر ${p.remainingToPick} هدية إضافية`
                      : `Select ${p.remainingToPick} More Gift`
                    : isArabic
                    ? "اختر هديتك المجانية"
                    : "Select Complimentary Gift"}
                </span>
              </button>
            )}
          </div>
        );
      })}

      {activePickerProgress && (
        <BogoGiftPickerModal
          isOpen={Boolean(activePickerProgress)}
          onClose={() => setActivePickerCampaignSlug(null)}
          campaign={activePickerProgress.campaignObj}
          freeQtyAllowed={activePickerProgress.freeQty}
          paidQualifyingQty={activePickerProgress.qty}
        />
      )}
    </div>
  );
}
