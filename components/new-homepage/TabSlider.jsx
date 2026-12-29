"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Swiper, SwiperSlide } from "swiper/react";
import { Keyboard } from "swiper/modules";
import { motion, AnimatePresence } from "framer-motion";
import { renderPrice } from "@/utlis/priceRenderer";
import "swiper/css";
import styles from "./TabSlider.module.css";

import { useContextElement } from "@/context/Context";
import { authFetch } from "@/lib/apiClient";
import { useLocale, useTranslations } from "next-intl";
import { useMenu } from "@/context/MenuContext";
import Skeleton from "@mui/material/Skeleton";
import LabelIcon from "@/components/labels/LabelIcon";
import BogoBadge from "@/components/common/BogoBadge";
import {
  UaeRibbonTopRight,
  UaeRibbonBottomLeft,
  UaeSkylineBackdrop,
} from "@/components/common/ProductCard";
import { useUaeTheme } from "@/utils/uaeTheme";
import { useWinterTheme } from "@/utils/winterTheme";
import { WinterCompactMountains, WinterMountainHorizon } from "@/components/new-homepage/WinterDecor";
import { removeSpecialCharactersAndAmp } from "@/utils/shop";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

const filterCategories = [
  { id: "All", key: "all" },
  { id: "Perfumes", key: "perfumes" },
  { id: "Dakhoon", key: "dakhoon" },
  { id: "Concentrated Parfum", key: "concentratedParfum" },
  { id: "Gift Sets", key: "giftSets" },
  { id: "Care Essentials", key: "careEssentials" },
];

/* ===== SAME HELPERS AS SHOP PAGE ===== */
const clean = (s = "") =>
  s
    .replace(/&amp;/g, "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .join("-")
    .toLowerCase();

const decodeHtml = (s = "") => s.replace(/&amp;/g, "&");

// True only while now is within the discount's start/end window
const isDiscountActive = (d) => {
  if (!d) return false;
  const parse = (v) => (v ? new Date(String(v).replace(" ", "T")) : null);
  const now = new Date();
  const start = parse(d.start_date);
  const end = parse(d.end_date);
  if (start && !isNaN(start) && now < start) return false;
  if (end && !isNaN(end) && now > end) return false;
  return true;
};

const isSubcat = (cat, sub) =>
  sub
    ? clean(sub.subcategory_name)
    : ["gift-sets", "hair-mist", "extrait-de-parfum"].includes(clean(cat))
      ? clean(cat)
      : "online-exclusive";

const TabSliderSkeleton = () => {
  return (
    <div style={{ width: '100%', padding: "100px 0", textAlign: "center" }}>
      {/* Header Skeleton */}
      <div className="d-flex flex-column align-items-center mb-5">
        <Skeleton variant="text" width={220} height={24} sx={{ bgcolor: 'rgba(0,0,0,0.05)', mb: 2 }} />
        <Skeleton variant="text" width={340} height={56} sx={{ bgcolor: 'rgba(0,0,0,0.05)', mb: 2 }} />
        <Skeleton variant="rectangular" width={80} height={2} sx={{ bgcolor: 'rgba(185,161,107,0.2)', mb: 4 }} />
      </div>

      {/* Tabs Skeleton */}
      <div className="d-flex justify-content-center gap-4 mb-5 overflow-hidden px-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} variant="rounded" width={80} height={25} sx={{ bgcolor: 'rgba(0,0,0,0.05)', borderRadius: '20px' }} />
        ))}
      </div>

      {/* Cards Row Skeleton */}
      <div className="d-flex justify-content-center gap-4 mb-5 overflow-hidden px-4">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex-shrink-0" style={{ width: "240px" }}>
            <Skeleton variant="rectangular" width="100%" height={300} sx={{ bgcolor: 'rgba(0,0,0,0.05)', borderRadius: '12px' }} />
          </div>
        ))}
      </div>

      {/* Bottom Info Skeleton */}
      <div className="d-flex flex-column align-items-center mt-5">
        <Skeleton variant="text" width={120} height={24} sx={{ bgcolor: 'rgba(0,0,0,0.05)', mb: 1 }} />
        <Skeleton variant="text" width={280} height={42} sx={{ bgcolor: 'rgba(0,0,0,0.05)', mb: 2 }} />
        <Skeleton variant="rectangular" width={160} height={50} sx={{ bgcolor: 'rgba(0,0,0,0.05)', borderRadius: '99px' }} />
      </div>
    </div>
  );
};

export default function PopularProducts() {
  const t = useTranslations("PopularProducts");
  const tRoot = useTranslations();
  const { addProductToCart, cartProducts, setCartProducts, triggerToast } = useContextElement();
  const locale = useLocale();
  const isUaeTheme = useUaeTheme();
  const isWinterTheme = useWinterTheme();

  const { currency, isLoading: isMenuLoading } = useMenu();

  const [apiData, setApiData] = useState({});
  const [currentCategory, setCurrentCategory] = useState("All");
  const [activeIndex, setActiveIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  const getProductQuantity = (id) => {
    const item = (cartProducts || []).find((p) => p.product_id === id && !p.is_gift);
    return item ? item.quantity : 0;
  };

  const updateQuantity = (productOrId, delta) => {
    if (!setCartProducts) return;

    const product =
      typeof productOrId === "object" && productOrId !== null
        ? productOrId
        : filtered.find((p) => p.product_id === productOrId);
    const targetId = product?.product_id ?? productOrId;

    setCartProducts((prev = []) => {
      return prev
        .map((p) => {
          if (p.product_id === targetId && !p.is_gift) {
            const effectiveProduct = product || p;
            const stock = Number(effectiveProduct?.product_qty ?? p?.product_qty) || 0;
            const maxOrder = Number(effectiveProduct?.maximum_order_quantity ?? p?.maximum_order_quantity) || 0;
            const limit = maxOrder > 0 ? (stock > 0 ? Math.min(maxOrder, stock) : maxOrder) : stock;

            const newQty = (p.quantity || 1) + delta;
            const rawName =
              locale === "ar"
                ? effectiveProduct?.product_name_ar || effectiveProduct?.product_name
                : effectiveProduct?.product_name;
            const toastName = rawName
              ? removeSpecialCharactersAndAmp(rawName)
              : "";

            if (newQty <= 0) {
              if (triggerToast) {
                triggerToast({
                  product: effectiveProduct,
                  name: toastName,
                  message: tRoot("Removed from cart"),
                  type: "delete",
                  duration: 2500,
                });
              }
              return null;
            }

            if (delta > 0 && newQty > limit) {
              const msg =
                maxOrder > 0 && newQty > maxOrder
                  ? (tRoot.has("CartDrawer.MaxQuantityAllowed")
                      ? tRoot("CartDrawer.MaxQuantityAllowed", { limit: maxOrder })
                      : `${tRoot("Maximum allowed quantity is")} ${maxOrder}`)
                  : (locale === "ar" && tRoot.has("CartDrawer.MaxQuantityAvailable")
                      ? tRoot("CartDrawer.MaxQuantityAvailable")
                      : `${tRoot("Only")} ${stock} ${tRoot("left in stock")}`);
              if (triggerToast) {
                triggerToast({
                  product: effectiveProduct,
                  name: toastName,
                  message: msg,
                  type: "error",
                  duration: 3000,
                });
              }
              return p;
            }

            return { ...p, quantity: newQty };
          }
          return p;
        })
        .filter(Boolean);
    });
  };

  /* ================= FETCH ================= */
  async function fetchProducts() {
    setLoading(true);
    try {
      const res = await authFetch("api/getBestSelling", { cache: "no-store" });
      const data = await res.json();
      setApiData(data || {});
    } catch (err) {
      // console.error("API error:", err);
      setApiData({});
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    fetchProducts();
    if (typeof window !== "undefined") {
      window.addEventListener("auth-token-changed", fetchProducts);
      window.addEventListener("user-logged-out", fetchProducts);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("auth-token-changed", fetchProducts);
        window.removeEventListener("user-logged-out", fetchProducts);
      }
    };
  }, []);

  /* ================= FILTER LOGIC ================= */
  const filtered = useMemo(() => {
    if (!apiData || Object.keys(apiData).length === 0) return [];

    const onlyInStock = (arr) =>
      (arr || []).filter((p) => Number(p.product_qty) > 0);

    // ALL → top 2 from EACH category (no duplicates)
    if (currentCategory === "All") {
      const map = new Map();

      Object.values(apiData).forEach((items) => {
        onlyInStock(items)
          .sort((a, b) => (b?.sales || 0) - (a?.sales || 0))
          .slice(0, 2)
          .forEach((p) => {
            if (!map.has(p.product_id)) {
              map.set(p.product_id, p);
            }
          });
      });

      return Array.from(map.values());
    }

    // CATEGORY → best sellers (in stock only)
    return onlyInStock(apiData[currentCategory]).sort(
      (a, b) => (b?.sales || 0) - (a?.sales || 0)
    );
  }, [apiData, currentCategory]);

  const activeProduct =
    filtered.length > 0 ? filtered[activeIndex % filtered.length] : null;

  // Fix: center small lists and ensure the middle item starts as active
  const canLoop = filtered.length > 5;
  const shouldCenter = true;
  const initialSlideIndex = canLoop ? 0 : Math.floor(filtered.length / 2);

  useEffect(() => {
    setActiveIndex(initialSlideIndex);
  }, [currentCategory, initialSlideIndex]);

  return (
    <section className={`${styles.section}${isWinterTheme ? " winter-tab-section" : ""}`}>
      {loading ? (
        <TabSliderSkeleton />
      ) : (
        <>
          {/* Subtle texture overlay */}
          <div className={styles.noiseOverlay} />

          {isWinterTheme && (
            <WinterMountainHorizon
              className="winter-tab-header-mountains"
              variant="light"
              withStars
            />
          )}

          {/* ===== PREMIUM HEADER & TABS ===== */}
          <div className={styles.headerWrapper}>
            <div className={`${styles.headerGlow}${isWinterTheme ? " winter-tab-glow" : ""}`} />

            {/* Sub-tagline with animation */}
            <motion.div
              className={`${styles.subTagline}${isWinterTheme ? " winter-tab-subtagline" : ""}`}
              style={{ fontFamily: locale === 'ar' ? 'inherit' : "'Inter', sans-serif" }}
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            >
              <span className={`${styles.subTaglineLine}${isWinterTheme ? " winter-tab-subtagline-line" : ""}`} />
              <h1 className={styles.subTaglineHeading}>{t("subTitle")}</h1>
              <span className={`${styles.subTaglineLine}${isWinterTheme ? " winter-tab-subtagline-line" : ""}`} />
            </motion.div>

            {/* Main title with rich gradient & glow */}
            <motion.h2
              className={`${styles.mainTitle}${isWinterTheme ? " winter-tab-title" : ""}`}
              style={{
                fontFamily: locale === 'ar' ? 'inherit' : "'Playfair Display', serif",
                letterSpacing: locale === 'ar' ? '0' : '2px',
              }}
              initial={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
              whileInView={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
            >
              {t("title")}
            </motion.h2>

            {/* Modern Animated Divider */}
            <motion.div
              className={styles.modernDivider}
              initial={{ opacity: 0, width: "0%" }}
              whileInView={{ opacity: 1, width: "100%" }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 1, delay: 0.2, ease: "easeInOut" }}
            >
              <div className={`${styles.dividerLineLeft}${isWinterTheme ? " winter-tab-divider-left" : ""}`} />
              <motion.div
                className={`${styles.dividerDiamond}${isWinterTheme ? " winter-tab-diamond" : ""}`}
                initial={{ rotate: 0, scale: 0 }}
                whileInView={{ rotate: 45, scale: 1 }}
                transition={{ duration: 0.6, delay: 0.6 }}
              />
              <div className={`${styles.dividerLineRight}${isWinterTheme ? " winter-tab-divider-right" : ""}`} />
            </motion.div>

            {/* Micro-animated Underline Tabs */}
            <motion.div
              className={styles.scrollTabs}
              role="tablist"
              aria-label="Product Categories"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
            >
              {filterCategories.map((cat) => (
                <button
                  key={cat.id}
                  role="tab"
                  aria-selected={currentCategory === cat.id}
                  onClick={() => {
                    setCurrentCategory(cat.id);
                  }}
                  className={styles.tabButton}
                  style={{
                    color: currentCategory === cat.id
                      ? (isWinterTheme ? "#0f2236" : "#1a1714")
                      : (isWinterTheme ? "#4f6b87" : "#8a8078"),
                    fontWeight: currentCategory === cat.id ? 700 : 500,
                    fontFamily: locale === 'ar' ? 'inherit' : "'Inter', sans-serif",
                    fontSize: locale === 'ar' ? 'clamp(0.95rem, 2.5vw, 1.1rem)' : 'clamp(0.75rem, 2vw, 0.85rem)',
                    letterSpacing: locale === 'ar' ? '0' : '1.5px'
                  }}
                >
                  {t(cat.key)}
                  {currentCategory === cat.id && (
                    <motion.div
                      layoutId="activeTab"
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: '2px',
                        background: isWinterTheme ? '#2b5c8a' : '#1a1714'
                      }}
                      transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    />
                  )}
                </button>
              ))}
            </motion.div>
          </div>

          <motion.div
            className={`${styles.minimalSeparator}${isWinterTheme ? " winter-tab-separator" : ""}`}
            initial={{ opacity: 0, scaleX: 0 }}
            whileInView={{ opacity: 1, scaleX: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 1, delay: 0.6 }}
          />

          {/* ===== SLIDER ===== */}
          <div className={`popularProductsGutter ${styles.sliderContainer} ${isUaeTheme ? styles.sliderContainerUae : isWinterTheme ? "winter-tab-slider" : ""}`}>
            <Swiper
              key={currentCategory}
              modules={[Keyboard]}
              keyboard={{ enabled: true }}
              slideToClickedSlide={true}
              centeredSlides={shouldCenter}
              loop={canLoop}
              initialSlide={initialSlideIndex}
              speed={1200}
              grabCursor
              watchOverflow={false}
              breakpoints={{
                0: { slidesPerView: 1.65, spaceBetween: 14 },
                768: { slidesPerView: 3, spaceBetween: 24 },
                992: { slidesPerView: 3.8, spaceBetween: 30 },
                1200: { slidesPerView: 4.8, spaceBetween: 36 },
                1537: { slidesPerView: 5, spaceBetween: 56 },
              }}
              onSlideChange={(s) => setActiveIndex(s.realIndex)}
              style={{ overflow: "visible" }}
            >
              {filtered.map((item) => {
                let imgs = [];
                try {
                  imgs = item.images ? JSON.parse(item.images) : [];
                } catch {
                  // console.warn("Failed to parse product images for", item.product_id);
                }

                const isActive = activeProduct?.product_id === item.product_id;

                return (
                  <SwiperSlide key={item.product_id}>
                    <div className="product-card-wrapper">
                      <div
                        className={`product-card${isUaeTheme ? " product-card--uae-theme" : isWinterTheme ? " product-card--winter-theme" : ""}`}
                        style={isUaeTheme || isWinterTheme ? undefined : { background: "#f5f1eb" }}
                      >
                        {isUaeTheme && (
                          <>
                            <UaeRibbonTopRight />
                            <UaeRibbonBottomLeft />
                            <UaeSkylineBackdrop />
                          </>
                        )}
                        {!isUaeTheme && isWinterTheme && (
                          <>
                            <svg
                              className="pc__winter-frost-corner"
                              viewBox="0 0 32 32"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M16 3v26M3 16h26M6.8 6.8l18.4 18.4M25.2 6.8L6.8 25.2M13.5 6.5L16 9l2.5-2.5M13.5 25.5L16 23l2.5 2.5M6.5 13.5L9 16l-2.5 2.5M25.5 13.5L23 16l2.5 2.5"
                                stroke="#5f94c4"
                                strokeWidth="1.25"
                                strokeLinecap="round"
                              />
                            </svg>
                            <div className="pc__winter-mountains" aria-hidden="true">
                              <WinterCompactMountains
                                className="pc__winter-mountains-svg"
                                variant="light"
                              />
                            </div>
                          </>
                        )}

                        <div
                          className="pc__img-wrapper"
                          style={isUaeTheme || isWinterTheme ? undefined : { mixBlendMode: "multiply" }}
                        >
                          <Link
                            href={`/${locale}/shop/${clean(
                              item.category_name
                            )}/${isSubcat(
                              item.category_name,
                              item.subcategory
                            )}/${clean(item.product_name)}`}
                            className={isUaeTheme ? "pc__img-link" : undefined}
                          >
                            {imgs[0] && (
                              <Image
                                src={`${BASE_URL}storage/${imgs[0]}`}
                                width={330}
                                height={400}
                                alt={decodeHtml(item.product_name)}
                                className="pc__img"
                              />
                            )}
                            {imgs[1] && (
                              <Image
                                src={`${BASE_URL}storage/${imgs[1]}`}
                                width={330}
                                height={400}
                                alt={decodeHtml(item.product_name)}
                                className="pc__img pc__img-second"
                              />
                            )}
                          </Link>

                          {/* --- ADDED LABEL LOGIC --- */}
                          {Array.isArray(item.labels) && item.labels.length > 0 && (
                            <div
                              className={`d-flex flex-column position-absolute top-0 end-0 mt-2 me-2${isUaeTheme ? " pc__top-right-meta" : ""}`}
                              style={{ gap: "4px", zIndex: 10, pointerEvents: "none" }}
                            >
                              {item.labels.map((lbl, idx) => (
                                <LabelIcon
                                  key={idx}
                                  name={lbl.label_name}
                                  title={lbl.label_name}
                                  icon={lbl.label_color}
                                  size={40}
                                />
                              ))}
                            </div>
                          )}
                          {!Array.isArray(item.labels) && item.label_name && (
                            <div
                              className={`position-absolute top-0 end-0 mt-2 me-2${isUaeTheme ? " pc__top-right-meta" : ""}`}
                              style={{ zIndex: 10, pointerEvents: "none" }}
                            >
                              <LabelIcon
                                name={item.label_name}
                                title={item.label_name}
                                icon={item.label_color}
                                size={40}
                              />
                            </div>
                          )}

                          {item.product_qty <= 0 ? (
                            isUaeTheme ? (
                              <div className="product-label label--out-of-stock">
                                {t("outOfStock")}
                              </div>
                            ) : (
                              <div style={{ backgroundColor: "#dc3545", zIndex: 10, position: 'absolute', fontSize: '0.68rem', fontWeight: 700, padding: '4px 10px', letterSpacing: '1px' }} className={`product-label text-uppercase text-white top-0 mt-2 mx-2 ${locale === 'ar' ? 'right-0' : 'left-0'}`}>
                                {t("outOfStock")}
                              </div>
                            )
                          ) : (
                            isDiscountActive(item.discount) && item.discount.discount_type === 'percent' && (
                              isUaeTheme ? (
                                <div className="product-label label--sale">
                                  {t("sale", { value: item.discount.value })}
                                </div>
                              ) : (
                                <div style={{ backgroundColor: "#198754", zIndex: 10, position: 'absolute', fontSize: '0.68rem', fontWeight: 700, padding: '4px 10px', letterSpacing: '1px' }} className={`product-label text-uppercase text-white top-0 mt-2 mx-2 ${locale === 'ar' ? 'right-0' : 'left-0'}`}>
                                  {t("sale", { value: item.discount.value })}
                                </div>
                              )
                            )
                          )}
                          {item.product_qty > 0 && (
                            <BogoBadge
                              productId={item.product_id}
                              getLabel={(buy, get) => tRoot("Buy {buy} Get {get} Free", { buy, get })}
                              stacked={isDiscountActive(item.discount) && item.discount.discount_type === 'percent'}
                            />
                          )}
                          {/* --- END LABEL LOGIC --- */}

                          {/* ✅ ADD TO CART & QUANTITY ACTIONS — ONLY CENTER SLIDE */}
                          {isActive && (
                            <div className="product-card__actions">
                              {getProductQuantity(item.product_id) > 0 ? (
                                <div className="pc__qty-selector--desktop">
                                  <button
                                    className="qty-btn"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      updateQuantity(item, -1);
                                    }}
                                    aria-label="Decrease quantity"
                                  >
                                    −
                                  </button>
                                  <span className="qty-value">{getProductQuantity(item.product_id)}</span>
                                  <button
                                    className="qty-btn"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      updateQuantity(item, 1);
                                    }}
                                    aria-label="Increase quantity"
                                  >
                                    +
                                  </button>
                                </div>
                              ) : item.product_qty > 0 ? (
                                <button
                                  className="btn btn-primary js-add-cart w-100 h-100 border-0"
                                  style={{ height: '44px', background: 'none' }}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    addProductToCart({
                                      ...item,
                                      category_name: item.category_name,
                                      subcategory_name: item.subcategory?.subcategory_name,
                                    });
                                  }}
                                >
                                  {(item?.collection_name?.trim()?.toLowerCase() === "pre book" || item?.collection_name?.trim()?.toLowerCase() === "pre-book")
                                    ? (t.has("preBook") ? t("preBook") : (t.has("Pre Book") ? t("Pre Book") : "Pre Book"))
                                    : t("addToCart")}
                                </button>
                              ) : (
                                <button
                                  className="btn btn-out-of-stock w-100 h-100 border-0 text-white"
                                  disabled
                                  style={{ height: '44px', background: 'none' }}
                                >
                                  {t("outOfStock")}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </SwiperSlide>
                );
              })}
            </Swiper>

          </div>

          {/* ===== INFO BLOCK ===== */}
          <div className={`${styles.infoBlock} ${isUaeTheme ? styles.infoBlockUae : isWinterTheme ? "winter-info-block" : ""}`}>
            <AnimatePresence mode="popLayout">
              {activeProduct && (
                <motion.div
                  key={`${currentCategory}-${activeProduct.product_id}`}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.5, ease: [0.19, 1, 0.22, 1] }}
                  className={styles.infoBlockInner}
                >
                  <div className={styles.categoryLabelWrapper}>
                    <div className={`${styles.categoryLabelLine}${isWinterTheme ? " winter-category-line" : ""}`} />
                    <span
                      className={`${styles.categoryLabel}${isWinterTheme ? " winter-category-label" : ""}`}
                      style={{ fontFamily: locale === 'ar' ? 'inherit' : "'Inter', sans-serif" }}
                    >
                      {locale === 'ar' ? activeProduct.category_name_ar : activeProduct.category_name}
                    </span>
                    <div className={`${styles.categoryLabelLine}${isWinterTheme ? " winter-category-line" : ""}`} />
                  </div>

                  <h3
                    className={`${styles.productName}${isWinterTheme ? " winter-product-name" : ""}`}
                    style={{
                      fontFamily: locale === 'ar' ? 'inherit' : "'Playfair Display', serif",
                      fontStyle: locale === 'ar' ? 'normal' : 'italic'
                    }}
                  >
                    {locale === 'ar' ? decodeHtml(activeProduct.product_name_ar) : decodeHtml(activeProduct.product_name)}
                  </h3>

                  <div
                    className={`${styles.productPrice}${isWinterTheme ? " winter-product-price" : ""}`}
                    style={{ fontFamily: locale === 'ar' ? 'inherit' : "'Inter', sans-serif" }}
                  >
                    {renderPrice(activeProduct, currency)}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Link
                href={currentCategory === "All" ? `/${locale}/shop` : `/${locale}/product-category/${clean(currentCategory)}`}
                className={`${styles.collectionButton}${isWinterTheme ? " winter-collection-btn" : ""}`}
              >
                <span>{t("viewFullCollection")}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
