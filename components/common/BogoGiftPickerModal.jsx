"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import he from "he";
import { useLocale } from "next-intl";
import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import {
  getAvailableBogoGiftStock,
  markBogoCampaignSkipped,
} from "@/utils/bogo";
import "./BogoGiftPickerModal.css";

const buildGiftImageUrl = (img) => {
  if (!img) return "/assets/images/ahmed-favicon.png";
  if (/^https?:\/\//i.test(img)) return img;
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");
  return `${base}storage/${String(img).replace(/^\/+/, "")}`;
};

const extractNotesList = (product, isArabic) => {
  const raw = [
    isArabic ? product.top_note_ar || product.top_note : product.top_note,
    isArabic ? product.heart_note_ar || product.heart_note : product.heart_note,
    isArabic ? product.base_note_ar || product.base_note : product.base_note,
  ]
    .filter(Boolean)
    .flatMap((entry) =>
      String(entry)
        .split(/[,،/|]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );

  const unique = [];
  const seen = new Set();
  for (const note of raw) {
    const lower = note.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      unique.push(note);
    }
    if (unique.length >= 3) break;
  }
  return unique;
};

const classifyScentBucket = (product) => {
  const text = [
    product.olfactory_family,
    product.top_note,
    product.heart_note,
    product.base_note,
    product.product_name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (/(oud|wood|amber|leather|spice|incense|oriental|sandal|patchouli|saffron)/.test(text)) {
    return "oriental_woody";
  }
  if (/(rose|floral|jasmine|citrus|bergamot|fresh|fruity|aqua|marine|vanilla|musk)/.test(text)) {
    return "floral_fresh";
  }
  return "other";
};

/**
 * Accessible, responsive Gift Picker Modal / Mobile Bottom Sheet for BOGO Gift-Pool campaigns
 * (e.g. "Buy 2 from any category, get 1 free from Online Exclusives").
 */
export default function BogoGiftPickerModal({
  isOpen,
  onClose,
  campaign,
  freeQtyAllowed = 1,
  paidQualifyingQty = 0,
  forcedOpen = false,
  onProceedOrder,
}) {
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { cartProducts, setCartProducts } = useContextElement();
  const { currency } = useMenu();
  const currencySymbol = currency?.symbol || "AED";

  const [mounted, setMounted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [scentFilter, setScentFilter] = useState("all");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const titleId = `bogo-modal-title-${campaign?.id || "gift"}`;
  const descId = `bogo-modal-desc-${campaign?.id || "gift"}`;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock body scroll, capture trigger focus, trap Tab focus, and handle Escape key
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;

    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const firstFocusable = dialog.querySelector(
        'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (firstFocusable) firstFocusable.focus();
    }, 30);

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose?.();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (
        previousFocusRef.current &&
        typeof previousFocusRef.current.focus === "function"
      ) {
        try {
          previousFocusRef.current.focus();
        } catch {
          // ignore focus restore failure if element unmounted
        }
      }
    };
  }, [isOpen, onClose]);

  const campaignSlug = campaign?.campaign;
  const freePool = useMemo(
    () =>
      Array.isArray(campaign?.explicitFreeProducts) &&
      campaign.explicitFreeProducts.length > 0
        ? campaign.explicitFreeProducts
        : Array.isArray(campaign?.free_products)
        ? campaign.free_products
        : [],
    [campaign]
  );

  // Current selected BOGO gifts in cart for this campaign
  const selectedGiftsMap = useMemo(() => {
    const map = new Map();
    if (!campaignSlug || !Array.isArray(cartProducts)) return map;
    cartProducts.forEach((item) => {
      if (
        item?.is_gift &&
        item?.type === "bogo" &&
        item?.campaign === campaignSlug
      ) {
        const pid = String(item.product_id);
        map.set(pid, (map.get(pid) || 0) + (Number(item.quantity) || 0));
      }
    });
    return map;
  }, [cartProducts, campaignSlug]);

  const selectedTotalQty = useMemo(() => {
    let sum = 0;
    selectedGiftsMap.forEach((qty) => {
      sum += qty;
    });
    return sum;
  }, [selectedGiftsMap]);

  const totalSavedValue = useMemo(() => {
    let total = 0;
    freePool.forEach((fp) => {
      const pickedQty = selectedGiftsMap.get(String(fp.product_id)) || 0;
      if (pickedQty > 0) {
        total += pickedQty * Number(fp.original_price || 0);
      }
    });
    return Number(total.toFixed(2));
  }, [freePool, selectedGiftsMap]);

  // Enrich & sort pool: selected items & in-stock items first, out-of-stock at the end
  const enrichedPool = useMemo(() => {
    return freePool
      .map((fp) => {
        const pid = String(fp.product_id);
        const selectedQty = selectedGiftsMap.get(pid) || 0;
        const maxStockForGift = getAvailableBogoGiftStock(
          fp,
          cartProducts,
          campaignSlug
        );
        const isOutOfStock = maxStockForGift <= 0 && selectedQty === 0;
        const displayName = he.decode(
          (isArabic && fp.product_name_ar) || fp.product_name || ""
        );
        const notes = extractNotesList(fp, isArabic);
        const bucket = classifyScentBucket(fp);

        return {
          ...fp,
          pid,
          selectedQty,
          maxStockForGift,
          isOutOfStock,
          displayName,
          notes,
          bucket,
        };
      })
      .sort((a, b) => {
        if (a.isOutOfStock !== b.isOutOfStock) {
          return a.isOutOfStock ? 1 : -1;
        }
        return (b.original_price || 0) - (a.original_price || 0);
      });
  }, [freePool, selectedGiftsMap, cartProducts, campaignSlug, isArabic]);

  const hasScentBuckets = useMemo(() => {
    if (enrichedPool.length <= 6) return false;
    const hasWoody = enrichedPool.some((p) => p.bucket === "oriental_woody");
    const hasFloral = enrichedPool.some((p) => p.bucket === "floral_fresh");
    return hasWoody && hasFloral;
  }, [enrichedPool]);

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPool.filter((p) => {
      if (scentFilter !== "all" && p.bucket !== scentFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.displayName,
        p.product_name,
        p.product_name_ar,
        p.olfactory_family,
        ...p.notes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [enrichedPool, searchQuery, scentFilter]);

  const updateGiftQuantityInCart = (giftProduct, nextQty, replaceAll = false) => {
    if (!campaignSlug || !giftProduct) return;
    const targetPid = String(giftProduct.product_id);
    const maxStock = getAvailableBogoGiftStock(
      giftProduct,
      cartProducts,
      campaignSlug
    );
    const safeQty = Math.max(0, Math.min(nextQty, maxStock, freeQtyAllowed));

    markBogoCampaignSkipped(campaignSlug, false);

    const nonCampaignItems = [];
    const currentCampaignGifts = [];

    cartProducts.forEach((item) => {
      if (
        item?.is_gift &&
        item?.type === "bogo" &&
        item?.campaign === campaignSlug
      ) {
        currentCampaignGifts.push(item);
      } else {
        nonCampaignItems.push(item);
      }
    });

    let updatedGifts;
    if (replaceAll) {
      updatedGifts =
        safeQty > 0
          ? [
              {
                ...giftProduct,
                product_id: giftProduct.product_id,
                product_name: giftProduct.product_name,
                product_name_ar: giftProduct.product_name_ar || null,
                image: giftProduct.image || "",
                category_name: giftProduct.category_name || "Online Exclusive",
                subcategory_name:
                  giftProduct.subcategory_name || "Online Exclusive",
                price: 0,
                original_price: Number(giftProduct.original_price || 0),
                product_qty: giftProduct.product_qty ?? null,
                quantity: safeQty,
                is_gift: true,
                type: "bogo",
                campaign: campaignSlug,
                discount: null,
                coupon: [],
                unique_key: `bogo-gift-${campaignSlug}-${targetPid}`,
              },
            ]
          : [];
    } else {
      const others = currentCampaignGifts.filter(
        (g) => String(g.product_id) !== targetPid
      );
      const othersSum = others.reduce(
        (s, g) => s + (Number(g.quantity) || 0),
        0
      );
      const cappedQty = Math.max(
        0,
        Math.min(safeQty, freeQtyAllowed - othersSum)
      );

      updatedGifts =
        cappedQty > 0
          ? [
              ...others,
              {
                ...giftProduct,
                product_id: giftProduct.product_id,
                product_name: giftProduct.product_name,
                product_name_ar: giftProduct.product_name_ar || null,
                image: giftProduct.image || "",
                category_name: giftProduct.category_name || "Online Exclusive",
                subcategory_name:
                  giftProduct.subcategory_name || "Online Exclusive",
                price: 0,
                original_price: Number(giftProduct.original_price || 0),
                product_qty: giftProduct.product_qty ?? null,
                quantity: cappedQty,
                is_gift: true,
                type: "bogo",
                campaign: campaignSlug,
                discount: null,
                coupon: [],
                unique_key: `bogo-gift-${campaignSlug}-${targetPid}`,
              },
            ]
          : others;
    }

    setCartProducts([...nonCampaignItems, ...updatedGifts]);

    const label = giftProduct.displayName || giftProduct.product_name || "";
    if (safeQty > 0) {
      setLiveAnnouncement(
        isArabic
          ? `تم اختيار ${label} كهدية مجانية`
          : `Selected ${label} as free gift`
      );
    } else {
      setLiveAnnouncement(
        isArabic
          ? `تمت إزالة ${label} من الهدايا المجانية`
          : `Removed ${label} from free gifts`
      );
    }
  };

  const handleCardSelectToggle = (giftProduct) => {
    if (giftProduct.isOutOfStock) return;

    if (freeQtyAllowed === 1) {
      if (giftProduct.selectedQty > 0) {
        updateGiftQuantityInCart(giftProduct, 0, true);
      } else {
        // 1-tap smart swap when 1 gift is allowed
        updateGiftQuantityInCart(giftProduct, 1, true);
      }
      return;
    }

    // Multi-gift mode (freeQtyAllowed > 1)
    if (giftProduct.selectedQty > 0) {
      updateGiftQuantityInCart(giftProduct, 0, false);
    } else if (selectedTotalQty < freeQtyAllowed) {
      updateGiftQuantityInCart(giftProduct, 1, false);
    }
  };

  const handleConfirm = () => {
    markBogoCampaignSkipped(campaignSlug, false);
    onClose?.();
    if (forcedOpen && typeof onProceedOrder === "function") {
      onProceedOrder();
    }
  };

  const handleSkipFreeGifts = () => {
    if (campaignSlug) {
      markBogoCampaignSkipped(campaignSlug, true);
      const withoutCampaignGifts = cartProducts.filter(
        (item) =>
          !(
            item?.is_gift &&
            item?.type === "bogo" &&
            item?.campaign === campaignSlug
          )
      );
      if (withoutCampaignGifts.length !== cartProducts.length) {
        setCartProducts(withoutCampaignGifts);
      }
    }
    onClose?.();
    if (forcedOpen && typeof onProceedOrder === "function") {
      onProceedOrder();
    }
  };

  if (!isOpen || !mounted || !campaign) return null;

  const remainingSlots = Math.max(0, freeQtyAllowed - selectedTotalQty);
  const isAllPicked = selectedTotalQty >= freeQtyAllowed && freeQtyAllowed > 0;

  return createPortal(
    <div
      className="bogo-modal-overlay"
      dir={isArabic ? "rtl" : "ltr"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="bogo-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className="bogo-sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        {/* Header */}
        <div className="bogo-modal-header">
          <div className="bogo-modal-title-wrap">
            <span className="bogo-modal-eyebrow">
              {campaign?.name
                ? he.decode(campaign.name)
                : isArabic
                ? "هدية حصرية أونلاين"
                : "Complimentary Online Exclusive"}
            </span>
            <h2 id={titleId} className="bogo-modal-title">
              {isArabic
                ? freeQtyAllowed > 1
                  ? `اختر ${freeQtyAllowed} عطور مجانية`
                  : "اختر عطرك المجاني"
                : freeQtyAllowed > 1
                ? `Select ${freeQtyAllowed} Complimentary Fragrances`
                : "Select Your Complimentary Fragrance"}
            </h2>
            {forcedOpen && (
              <p id={descId} className="bogo-modal-subtitle">
                {isArabic
                  ? "يرجى اختيار هديتك المجانية قبل إتمام الطلب."
                  : "Choose your complimentary fragrance before placing your order."}
              </p>
            )}
          </div>

          <div className="bogo-modal-header-right">
            <span
              className={`bogo-modal-slot-count ${
                isAllPicked ? "bogo-modal-slot-count--complete" : ""
              }`}
            >
              {selectedTotalQty} / {freeQtyAllowed}{" "}
              {isArabic ? "محدد" : "selected"}
            </span>

            <button
              type="button"
              className="bogo-modal-close-btn"
              onClick={onClose}
              aria-label={isArabic ? "إغلاق نافذة اختيار الهدية" : "Close free gift picker"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Search & Scent Filter Toolbar */}
        {enrichedPool.length > 4 && (
          <div className="bogo-modal-toolbar">
            <div className="bogo-search-box">
              <span className="bogo-search-icon" aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className="bogo-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isArabic
                    ? "ابحث بالاسم أو النوتات..."
                    : "Search by name or note..."
                }
                aria-label={isArabic ? "ابحث عن عطر مجاني" : "Search free fragrances"}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="bogo-search-clear"
                  onClick={() => setSearchQuery("")}
                  aria-label={isArabic ? "مسح البحث" : "Clear search"}
                >
                  ✕
                </button>
              )}
            </div>

            {hasScentBuckets && (
              <div
                className="bogo-filter-chips"
                role="group"
                aria-label={isArabic ? "تصفية حسب عائلة العطر" : "Filter by scent family"}
              >
                {[
                  { key: "all", label: isArabic ? "الكل" : "All" },
                  {
                    key: "oriental_woody",
                    label: isArabic ? "شرقي وخشبي" : "Oriental & Woody",
                  },
                  {
                    key: "floral_fresh",
                    label: isArabic ? "زهري ومنعش" : "Floral & Fresh",
                  },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`bogo-filter-chip ${
                      scentFilter === tab.key ? "bogo-filter-chip--active" : ""
                    }`}
                    aria-pressed={scentFilter === tab.key}
                    onClick={() => setScentFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Product Grid */}
        <div className="bogo-modal-body">
          {visibleProducts.length === 0 ? (
            <div className="bogo-empty-search">
              <p className="mb-2">
                {isArabic
                  ? "لا توجد عطور مطابقة لبحثك."
                  : "No matching fragrances found."}
              </p>
              <button
                type="button"
                className="bogo-filter-chip"
                onClick={() => {
                  setSearchQuery("");
                  setScentFilter("all");
                }}
              >
                {isArabic ? "عرض كل العطور المتاحة" : "Show all available gifts"}
              </button>
            </div>
          ) : (
            <div className="bogo-gifts-grid">
              {visibleProducts.map((product) => {
                const isSelected = product.selectedQty > 0;
                const canAddMoreOfThis =
                  !product.isOutOfStock &&
                  remainingSlots > 0 &&
                  product.selectedQty < product.maxStockForGift;
                const isMultiLocked =
                  freeQtyAllowed > 1 &&
                  !isSelected &&
                  remainingSlots === 0;

                return (
                  <article
                    key={product.pid}
                    className={`bogo-gift-card ${
                      isSelected ? "bogo-gift-card--selected" : ""
                    } ${product.isOutOfStock ? "bogo-gift-card--oos" : ""}`}
                    onClick={() => {
                      if (!product.isOutOfStock && !isMultiLocked && !(freeQtyAllowed > 1 && isSelected)) {
                        handleCardSelectToggle(product);
                      }
                    }}
                  >
                    <div className="bogo-gift-img-wrap">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={buildGiftImageUrl(product.image)}
                        alt={product.displayName}
                        className="bogo-gift-img"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/assets/images/ahmed-favicon.png";
                        }}
                      />

                      {product.isOutOfStock && (
                        <span className="bogo-gift-oos-tag">
                          {isArabic ? "نفد المخزون" : "Out of stock"}
                        </span>
                      )}

                      {isSelected && (
                        <span className="bogo-gift-check-badge" aria-hidden="true">
                          {freeQtyAllowed > 1 && product.selectedQty > 1
                            ? product.selectedQty
                            : "✓"}
                        </span>
                      )}
                    </div>

                    <div className="bogo-gift-content">
                      <h3 className="bogo-gift-name">{product.displayName}</h3>

                      <p className="bogo-gift-notes-line">
                        {product.notes.length > 0 ? product.notes.join(" · ") : "\u00A0"}
                      </p>

                      <div className="bogo-gift-price-row">
                        {product.original_price > 0 && (
                          <span className="bogo-gift-price-old">
                            {product.original_price.toFixed(2)} {currencySymbol}
                          </span>
                        )}
                        <span className="bogo-gift-price-complimentary">
                          {isArabic ? "هدية مجانية" : "Complimentary"}
                        </span>
                      </div>

                      <div
                        className="bogo-gift-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {freeQtyAllowed > 1 && isSelected ? (
                          <div className="bogo-qty-stepper">
                            <button
                              type="button"
                              className="bogo-qty-btn"
                              onClick={() =>
                                updateGiftQuantityInCart(
                                  product,
                                  product.selectedQty - 1,
                                  false
                                )
                              }
                              aria-label={
                                isArabic
                                  ? `تقليل كمية ${product.displayName}`
                                  : `Decrease quantity of ${product.displayName}`
                              }
                            >
                              −
                            </button>
                            <span className="bogo-qty-val">
                              {product.selectedQty}
                            </span>
                            <button
                              type="button"
                              className="bogo-qty-btn"
                              disabled={!canAddMoreOfThis}
                              onClick={() =>
                                updateGiftQuantityInCart(
                                  product,
                                  product.selectedQty + 1,
                                  false
                                )
                              }
                              aria-label={
                                isArabic
                                  ? `زيادة كمية ${product.displayName}`
                                  : `Increase quantity of ${product.displayName}`
                              }
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={product.isOutOfStock || isMultiLocked}
                            onClick={() => handleCardSelectToggle(product)}
                            className={`bogo-card-action-btn ${
                              isSelected ? "bogo-card-action-btn--selected" : ""
                            }`}
                            aria-pressed={isSelected}
                          >
                            {product.isOutOfStock
                              ? isArabic
                                ? "غير متوفر"
                                : "Unavailable"
                              : isSelected
                              ? isArabic
                                ? "تم الاختيار"
                                : "Selected"
                              : freeQtyAllowed === 1 && selectedTotalQty === 1
                              ? isArabic
                                ? "استبدال"
                                : "Replace"
                              : isMultiLocked
                              ? isArabic
                                ? "اكتمل العدد"
                                : "Limit Reached"
                              : isArabic
                              ? "اختيار"
                              : "Select"}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bogo-modal-footer">
          <div className="bogo-modal-footer-row">
            <p className="bogo-modal-savings-note">
              {selectedTotalQty > 0 ? (
                (() => {
                  const pickedNames = enrichedPool
                    .filter((p) => p.selectedQty > 0)
                    .map((p) =>
                      p.selectedQty > 1
                        ? `${p.displayName} ×${p.selectedQty}`
                        : p.displayName
                    )
                    .join(", ");
                  return isArabic ? (
                    <>
                      تم اختيار <strong>{pickedNames}</strong>
                      {totalSavedValue > 0
                        ? ` (${totalSavedValue.toFixed(2)} ${currencySymbol})`
                        : ""}
                    </>
                  ) : (
                    <>
                      Selected: <strong>{pickedNames}</strong>
                      {totalSavedValue > 0
                        ? ` (${totalSavedValue.toFixed(2)} ${currencySymbol} value)`
                        : ""}
                    </>
                  );
                })()
              ) : isArabic ? (
                `اختر ${freeQtyAllowed === 1 ? "عطراً واحداً" : `${freeQtyAllowed} عطور`} لإضافته إلى حقيبتك`
              ) : (
                `Select ${freeQtyAllowed} ${
                  freeQtyAllowed === 1 ? "fragrance" : "fragrances"
                } to add to your bag`
              )}
            </p>

            <button
              type="button"
              className="bogo-modal-primary-btn"
              disabled={selectedTotalQty === 0}
              onClick={handleConfirm}
            >
              {forcedOpen
                ? isArabic
                  ? "تأكيد ومتابعة الطلب"
                  : "Confirm & Place Order"
                : isArabic
                ? "إضافة إلى الحقيبة"
                : "Confirm Selection"}
            </button>
          </div>

          {forcedOpen && (
            <button
              type="button"
              className="bogo-modal-secondary-btn"
              onClick={handleSkipFreeGifts}
            >
              {isArabic
                ? "المتابعة بدون هدية مجانية"
                : "Continue without complimentary fragrance"}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
