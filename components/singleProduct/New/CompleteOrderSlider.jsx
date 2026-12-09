"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import { useLocale } from "next-intl";
import LabelIcon from "@/components/labels/LabelIcon";
import he from "he";
import toast from "react-hot-toast";
import styles from "./CompleteOrderSlider.module.css";

export default function CompleteOrderSlider({ products: propProducts }) {
  const [previewItem, setPreviewItem] = useState(null);
  const [swiperRef, setSwiperRef] = useState(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const uniqueProducts = (items) => {
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    return items.filter((p) => {
      const id = p.product_id || p.id;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  };

  const [products, setProducts] = useState(uniqueProducts(propProducts));
  const [isLoading, setIsLoading] = useState(!propProducts || propProducts.length === 0);
  const {
    cartProducts,
    setCartProducts,
    addProductToCart,
    removeProduct,
    isAddedToCartProducts,
  } = useContextElement();
  const { currency } = useMenu();
  const locale = useLocale();
  const isRtl = locale === "ar";

  const syncNavState = useCallback((sw) => {
    if (!sw) return;
    setCanPrev(!sw.isBeginning);
    setCanNext(!sw.isEnd);
  }, []);

  useEffect(() => {
    if (swiperRef) {
      swiperRef.update();
      syncNavState(swiperRef);
    }
  }, [products, swiperRef, syncNavState]);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setPreviewItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewItem]);

  const handleCardClick = (e, elm) => {
    if (e.target.closest("[data-cos-action]") || e.target.closest("button")) {
      return;
    }
    setPreviewItem(elm);
  };

  // Live-fetch fresh complete-order products on client to bypass SSR/page cache
  useEffect(() => {
    let isMounted = true;

    const fetchLiveCompleteOrderProducts = async () => {
      try {
        const timestamp = Date.now();
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}api/complete-order-products?_t=${timestamp}`
        );

        if (!res.ok) throw new Error("Failed to fetch complete order products");
        const json = await res.json();
        if (isMounted && json?.status && Array.isArray(json.data)) {
          setProducts(uniqueProducts(json.data));
          setIsLoading(false);
        }
      } catch (err) {
        console.error("Error fetching live complete order products:", err);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchLiveCompleteOrderProducts();

    return () => {
      isMounted = false;
    };
  }, []);

  const getProductCartQty = (productId) => {
    const item = cartProducts.find((p) => p.product_id === productId && !p.is_gift);
    return item ? item.quantity || 1 : 0;
  };

  const getStockLimit = (elm) => {
    const stock = Number(elm?.product_qty ?? 0);
    return Number.isFinite(stock) && stock > 0 ? stock : 0;
  };

  const getMaxOrderLimit = (elm) => {
    const rawMax = Number(elm?.maximum_order_quantity);
    return Number.isFinite(rawMax) && rawMax > 0 ? rawMax : null;
  };

  const getProductLimit = (elm) => {
    const stock = getStockLimit(elm);
    const maxOrder = getMaxOrderLimit(elm);
    return maxOrder !== null ? Math.min(stock, maxOrder) : stock;
  };

  const handleToggleProduct = (elm, e) => {
    if (e) e.stopPropagation();

    const isAdded = isAddedToCartProducts(elm.product_id);
    if (isAdded) {
      removeProduct(elm.product_id);
    } else {
      const stock = getStockLimit(elm);
      if (stock <= 0) return;

      const maxOrder = getMaxOrderLimit(elm);
      const formattedItem = {
        ...elm,
        product_id: elm.product_id,
        quantity: 1,
        product_qty: stock,
        maximum_order_quantity: maxOrder,
        is_gift: false,
        category_name: elm.category_name || "Perfumes",
        subcategory_name: elm.subcategory?.subcategory_name || "Oriental Fragrance",
      };
      addProductToCart(formattedItem);
    }
  };

  const handleUpdateQuantity = (elm, newQty, e) => {
    if (e) e.stopPropagation();

    const stock = getStockLimit(elm);
    const maxOrder = getMaxOrderLimit(elm);
    const limit = getProductLimit(elm);

    if (newQty <= 0) {
      removeProduct(elm.product_id);
      return;
    }

    if (newQty > limit) {
      const hitStock = newQty > stock;
      toast.error(
        hitStock
          ? isRtl
            ? "الكمية المطلوبة تتجاوز المخزون المتاح"
            : "Requested quantity exceeds available stock"
          : isRtl
            ? `الحد الأقصى المسموح به لهذا المنتج هو ${limit}`
            : `Maximum allowed quantity for this item is ${limit}`
      );
      return;
    }

    const items = [...cartProducts];
    const index = items.findIndex((p) => p.product_id === elm.product_id && !p.is_gift);

    if (index !== -1) {
      items[index] = {
        ...items[index],
        quantity: newQty,
        product_qty: stock,
        maximum_order_quantity: maxOrder,
        is_gift: false,
      };
      setCartProducts(items);
    } else {
      const formattedItem = {
        ...elm,
        product_id: elm.product_id,
        quantity: newQty,
        product_qty: stock,
        maximum_order_quantity: maxOrder,
        is_gift: false,
        category_name: elm.category_name || "Perfumes",
        subcategory_name: elm.subcategory?.subcategory_name || "Oriental Fragrance",
      };
      addProductToCart(formattedItem);
    }
  };

  const renderCardPrice = (elm) => {
    const symbol = currency?.symbol || "AED";
    const basePrice = Number(elm.price || 0);
    const isDiscountActive =
      elm.discount && (elm.discount.discount_type || elm.discount.value);

    if (isDiscountActive) {
      const discountVal = Number(elm.discount.value || 0);
      let discountedPrice = elm.discount.final_price;
      if (elm.discount.discount_type === "percent") {
        discountedPrice = (basePrice - (basePrice * discountVal) / 100).toFixed(2);
      } else if (elm.discount.discount_type === "amount") {
        discountedPrice =
          elm.discount.final_price || Math.max(0, basePrice - discountVal).toFixed(2);
      }

      return (
        <div className={styles.priceRow}>
          <span className={styles.priceCurrent}>
            {discountedPrice} {symbol}
          </span>
          <span className={styles.priceOld}>
            {basePrice.toFixed(2)} {symbol}
          </span>
        </div>
      );
    }

    if (elm.sale_price && Number(elm.sale_price) > 0 && Number(elm.sale_price) < basePrice) {
      return (
        <div className={styles.priceRow}>
          <span className={styles.priceCurrent}>
            {Number(elm.sale_price).toFixed(2)} {symbol}
          </span>
          <span className={styles.priceOld}>
            {basePrice.toFixed(2)} {symbol}
          </span>
        </div>
      );
    }

    return (
      <div className={styles.priceRow}>
        <span className={styles.priceCurrent}>
          {basePrice.toFixed(2)} {symbol}
        </span>
      </div>
    );
  };

  const getProductImage = (elm) => {
    if (elm.image) {
      return elm.image.startsWith("http")
        ? elm.image
        : `${process.env.NEXT_PUBLIC_API_URL}storage/${elm.image.replace(/^\/+/, "")}`;
    }

    if (elm.images) {
      try {
        const arr = typeof elm.images === "string" ? JSON.parse(elm.images) : elm.images;
        if (Array.isArray(arr) && arr.length > 0) {
          return arr[0].startsWith("http")
            ? arr[0]
            : `${process.env.NEXT_PUBLIC_API_URL}storage/${arr[0].replace(/^\/+/, "")}`;
        }
      } catch (e) {}
    }

    return "/assets/images/placeholder.png";
  };

  if (isLoading || !products || products.length === 0) {
    return null;
  }

  const showNav = canPrev || canNext;

  return (
    <section
      className={styles.sectionCard}
      dir={isRtl ? "rtl" : "ltr"}
      aria-label={isRtl ? "أكمل طلبك" : "Complete Your Order"}
    >
      {/* Section Header — matches Checkout & Cart .sectionHeader */}
      <div className={styles.sectionHeader}>
        <div className={styles.headingGroup}>
          <h2 className={styles.sectionTitle}>
            {isRtl ? "أكمل طلبك" : "Complete Your Order"}
          </h2>
          <p className={styles.sectionSubtitle}>
            {isRtl
              ? "أكياس تسوق إضافية ومنتجات مختارة"
              : "Extra shopping bags and add-ons"}
          </p>
        </div>

        {showNav && (
          <div className={styles.navGroup}>
            <button
              type="button"
              className={styles.navBtn}
              disabled={!canPrev}
              onClick={() => swiperRef?.slidePrev()}
              aria-label={isRtl ? "المنتجات السابقة" : "Previous items"}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                style={{ transform: isRtl ? "rotate(180deg)" : "none" }}
              >
                <path
                  d="M10 12L6 8L10 4"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              className={styles.navBtn}
              disabled={!canNext}
              onClick={() => swiperRef?.slideNext()}
              aria-label={isRtl ? "المنتجات التالية" : "Next items"}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                style={{ transform: isRtl ? "rotate(180deg)" : "none" }}
              >
                <path
                  d="M6 4L10 8L6 12"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        )}
      </div>

      {/* Product Slider */}
      <div className={styles.sliderWrap}>
        <Swiper
          key={locale}
          dir={isRtl ? "rtl" : "ltr"}
          onSwiper={(sw) => {
            setSwiperRef(sw);
            syncNavState(sw);
          }}
          onSlideChange={syncNavState}
          onResize={syncNavState}
          onBreakpoint={syncNavState}
          spaceBetween={12}
          slidesPerView={2.15}
          breakpoints={{
            320: { slidesPerView: 2.05, spaceBetween: 10 },
            480: { slidesPerView: 2.45, spaceBetween: 10 },
            768: { slidesPerView: 3.35, spaceBetween: 12 },
            992: { slidesPerView: 2.65, spaceBetween: 12 },
            1200: { slidesPerView: 3.35, spaceBetween: 12 },
          }}
        >
          {products.map((elm) => {
            const isAdded = isAddedToCartProducts(elm.product_id);
            const currentQty = getProductCartQty(elm.product_id);
            const stockLimit = getStockLimit(elm);
            const isOutOfStock = stockLimit <= 0;
            const productLimit = getProductLimit(elm);
            const isMaxQtyReached = currentQty >= productLimit;
            const hitStockCap = isMaxQtyReached && currentQty >= stockLimit;
            const hasSale =
              elm.discount ||
              (elm.sale_price &&
                Number(elm.sale_price) > 0 &&
                Number(elm.sale_price) < Number(elm.price));
            const displayName =
              isRtl && elm.product_name_ar
                ? elm.product_name_ar
                : elm.product_name
                  ? he.decode(elm.product_name)
                  : "Product";
            const imageUrl = getProductImage(elm);

            return (
              <SwiperSlide key={elm.product_id || elm.id} className={styles.slideItem}>
                <div
                  className={`${styles.card} ${isAdded ? styles.cardSelected : ""} ${
                    isOutOfStock ? styles.cardOutOfStock : ""
                  }`}
                  onClick={(e) => handleCardClick(e, elm)}
                >
                  {/* Framed Bottle Stage */}
                  <div className={styles.mediaBox}>
                    <div className={styles.badgeStackStart}>
                      {isOutOfStock ? (
                        <span className={`${styles.statusTag} ${styles.statusTagOut}`}>
                          {isRtl ? "نفد" : "Sold out"}
                        </span>
                      ) : hasSale ? (
                        <span className={`${styles.statusTag} ${styles.statusTagSale}`}>
                          {isRtl ? "خصم" : "Sale"}
                        </span>
                      ) : null}
                    </div>

                    <div className={styles.badgeStackEnd}>
                      {isAdded ? (
                        <span className={styles.selectedTick} aria-hidden="true">
                          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                            <path
                              d="M2.5 6.2L5 8.6L9.6 3.5"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </span>
                      ) : (
                        Array.isArray(elm.labels) &&
                        elm.labels.length > 0 &&
                        elm.labels.slice(0, 2).map((lbl, idx) => (
                          <LabelIcon
                            key={idx}
                            name={lbl.label_name}
                            title={lbl.label_name}
                            icon={lbl.label_color}
                            size={18}
                          />
                        ))
                      )}
                    </div>

                    <Image
                      src={imageUrl}
                      alt={displayName}
                      width={86}
                      height={86}
                      className={styles.productImg}
                    />
                  </div>

                  {/* Title & Price */}
                  <div className={styles.cardBody}>
                    <h3 className={styles.productTitle} title={displayName}>
                      {displayName}
                    </h3>
                    {renderCardPrice(elm)}
                  </div>

                  {/* Add Button / Cart-Matched Quantity Stepper */}
                  <div
                    className={styles.actionsWrap}
                    data-cos-action="true"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isAdded ? (
                      <div className={styles.qtyStepper}>
                        <button
                          type="button"
                          className={styles.qtyStepBtn}
                          onClick={(e) => handleUpdateQuantity(elm, currentQty - 1, e)}
                          aria-label={
                            currentQty <= 1
                              ? isRtl
                                ? `إزالة ${displayName}`
                                : `Remove ${displayName}`
                              : isRtl
                                ? "تقليل الكمية"
                                : "Decrease quantity"
                          }
                        >
                          -
                        </button>

                        <span className={styles.qtyValue}>{currentQty}</span>

                        <button
                          type="button"
                          className={styles.qtyStepBtn}
                          disabled={isMaxQtyReached}
                          onClick={(e) => handleUpdateQuantity(elm, currentQty + 1, e)}
                          title={
                            isMaxQtyReached
                              ? hitStockCap
                                ? isRtl
                                  ? `المخزون المتاح ${stockLimit}`
                                  : `Only ${stockLimit} in stock`
                                : isRtl
                                  ? `الحد الأقصى المسموح به ${productLimit}`
                                  : `Maximum allowed is ${productLimit}`
                              : ""
                          }
                          aria-label={isRtl ? "زيادة الكمية" : "Increase quantity"}
                        >
                          +
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={(e) => handleToggleProduct(elm, e)}
                        className={styles.addBtn}
                      >
                        {!isOutOfStock && (
                          <svg
                            width="11"
                            height="11"
                            viewBox="0 0 12 12"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M6 1.5V10.5M1.5 6H10.5"
                              stroke="currentColor"
                              strokeWidth="1.7"
                              strokeLinecap="round"
                            />
                          </svg>
                        )}
                        <span>
                          {isOutOfStock
                            ? isRtl
                              ? "نفد"
                              : "Sold out"
                            : isRtl
                              ? "أضف"
                              : "Add"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </SwiperSlide>
            );
          })}
        </Swiper>
      </div>

      {/* In-Place Quick Preview Modal — matches Checkout modal sheet */}
      {previewItem && (() => {
        const previewAdded = isAddedToCartProducts(previewItem.product_id);
        const previewQty = getProductCartQty(previewItem.product_id);
        const previewLimit = getProductLimit(previewItem);
        const previewMaxReached = previewQty >= previewLimit;
        const previewOutOfStock = getStockLimit(previewItem) <= 0;
        const previewName =
          isRtl && previewItem.product_name_ar
            ? previewItem.product_name_ar
            : he.decode(previewItem.product_name || "");

        return (
          <div
            className={styles.modalBackdrop}
            onClick={() => setPreviewItem(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={previewName}
              dir={isRtl ? "rtl" : "ltr"}
              className={styles.modalSheet}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.modalHeader}>
                {previewItem.category_name ? (
                  <span className={styles.modalCategory}>{previewItem.category_name}</span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  aria-label={isRtl ? "إغلاق" : "Close"}
                  className={styles.modalCloseBtn}
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>

              <div className={styles.modalMedia}>
                <Image
                  src={getProductImage(previewItem)}
                  alt={previewName || "Product"}
                  width={144}
                  height={144}
                  className={styles.modalImg}
                />
              </div>

              <h3 className={styles.modalTitle}>{previewName}</h3>

              <div className={styles.modalPriceWrap}>
                {renderCardPrice(previewItem)}
              </div>

              {previewItem.description && (
                <p className={styles.modalDesc}>
                  {he
                    .decode(String(previewItem.description).replace(/<[^>]+>/g, " "))
                    .trim()}
                </p>
              )}

              <div className={styles.modalActions}>
                {previewOutOfStock ? (
                  <button type="button" disabled className={styles.modalPrimaryBtn}>
                    {isRtl ? "نفد من المخزون" : "Sold Out"}
                  </button>
                ) : previewAdded ? (
                  <>
                    <div className={`${styles.qtyStepper} ${styles.modalStepper}`}>
                      <button
                        type="button"
                        className={styles.qtyStepBtn}
                        onClick={(e) => handleUpdateQuantity(previewItem, previewQty - 1, e)}
                        aria-label={isRtl ? "تقليل الكمية" : "Decrease quantity"}
                      >
                        -
                      </button>
                      <span className={styles.qtyValue}>{previewQty}</span>
                      <button
                        type="button"
                        className={styles.qtyStepBtn}
                        disabled={previewMaxReached}
                        onClick={(e) => handleUpdateQuantity(previewItem, previewQty + 1, e)}
                        aria-label={isRtl ? "زيادة الكمية" : "Increase quantity"}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(null)}
                      className={styles.modalPrimaryBtn}
                    >
                      {isRtl ? "تم" : "Done"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      handleToggleProduct(previewItem, e);
                      setPreviewItem(null);
                    }}
                    className={styles.modalPrimaryBtn}
                  >
                    {isRtl ? "أضف إلى الحقيبة" : "Add to Bag"}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
