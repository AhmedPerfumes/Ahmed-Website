"use client";

import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import Link from "next/link";
import { useState, useEffect } from "react";
import he from "he";
import { useLocale } from "next-intl";
import Pagination1 from "../common/Pagination1";
import TamaraWidget from "@/components/TamaraWidget";
import BogoProgress from "@/components/common/BogoProgress";
import CompleteOrderSlider from "@/components/singleProduct/New/CompleteOrderSlider";
import styles from "./Cart.module.css";

const CloseIcon = ({ size = 14 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const removeSpecialCharacters = (str) =>
  str
    ?.replace(/&amp;/g, "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();

const getSubcategorySlug = (category, subcategory, subcategoryName) => {
  if (subcategory && subcategory.subcategory_name) {
    return removeSpecialCharacters(subcategory.subcategory_name)
      ?.split(" ")
      .join("-")
      .toLowerCase();
  }
  if (subcategoryName) {
    return removeSpecialCharacters(subcategoryName)
      ?.split(" ")
      .join("-")
      .toLowerCase();
  }
  const cleanedCategory = removeSpecialCharacters(category)?.toLowerCase();
  if (cleanedCategory === "gift-sets") return "gift-sets";
  if (cleanedCategory === "hair-mist") return "hair-mist";
  if (cleanedCategory === "extrait-de-parfum") return "extrait-de-parfum";
  return "online-exclusive";
};

const getProductHref = (elm, locale) => {
  if (elm?.is_gift_card || !elm?.category_name || !elm?.product_name) return null;
  const categorySlug = removeSpecialCharacters(elm.category_name)
    ?.split(" ")
    .join("-")
    .toLowerCase();
  const subcategorySlug = getSubcategorySlug(
    elm.category_name,
    elm.subcategory,
    elm.subcategory_name
  );
  const productSlug = removeSpecialCharacters(he.decode(elm.product_name))
    ?.split(" ")
    .join("-")
    .toLowerCase();
  if (!categorySlug || !productSlug) return null;
  return `/${locale}/shop/${categorySlug}/${subcategorySlug}/${productSlug}`;
};

const getCartItemImage = (elm) => {
  if (elm?.is_gift_card) return "/assets/images/gift-card.png";
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");

  if (elm?.image) {
    if (/^https?:\/\//i.test(elm.image)) return elm.image;
    return `${base}storage/${String(elm.image).replace(/^\/+/, "")}`;
  }

  if (Array.isArray(elm?.images) && elm.images.length > 0) {
    const first = elm.images[0];
    if (/^https?:\/\//i.test(first)) return first;
    return `${base}storage/${String(first).replace(/^\/+/, "")}`;
  }

  if (typeof elm?.images === "string" && elm.images.trim()) {
    try {
      const parsed = JSON.parse(elm.images);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const first = parsed[0];
        if (/^https?:\/\//i.test(first)) return first;
        return `${base}storage/${String(first).replace(/^\/+/, "")}`;
      }
    } catch {
      // ignore invalid JSON
    }
  }

  return "/assets/images/ahmed-favicon.png";
};

const getItemPricing = (elm, currentDateTime) => {
  const qty = Number(elm?.quantity || 1);
  const basePrice = Number(elm?.price || 0);

  if (elm?.is_gift) {
    const origPrice = Number(elm?.original_price ?? elm?.price ?? 0);
    return {
      isGift: true,
      hasDiscount: false,
      unitCurrent: 0,
      unitOriginal: origPrice,
      lineCurrent: 0,
      lineOriginal: origPrice * qty,
      hasLineStrike: origPrice > 0,
      bogoFreeQty: 0,
    };
  }

  if (elm?.is_gift_card) {
    return {
      isGift: false,
      hasDiscount: false,
      unitCurrent: basePrice,
      unitOriginal: basePrice,
      lineCurrent: basePrice * qty,
      lineOriginal: basePrice * qty,
      hasLineStrike: false,
      bogoFreeQty: 0,
    };
  }

  const bogoFreeQty = Number(elm?.bogo_free_qty || 0);
  const paidQty = Math.max(0, qty - bogoFreeQty);
  let unitCurrent = basePrice;

  if (
    elm?.discount &&
    elm.discount.start_date &&
    elm.discount.end_date &&
    new Date(currentDateTime) >= new Date(elm.discount.start_date) &&
    new Date(currentDateTime) <= new Date(elm.discount.end_date)
  ) {
    if (elm.discount.discount_type === "percent") {
      unitCurrent = Number(
        (basePrice - (basePrice * Number(elm.discount.value || 0)) / 100).toFixed(2)
      );
    } else if (elm.discount.discount_type === "amount") {
      const rawDiscounted =
        elm.discount.final_price != null
          ? Number(elm.discount.final_price)
          : Math.max(0, basePrice - Number(elm.discount.value || 0));
      unitCurrent = Number(rawDiscounted.toFixed(2));
    }
  }

  const hasDiscount = unitCurrent < basePrice;
  const lineCurrent = paidQty * unitCurrent;
  const lineOriginal = qty * basePrice;

  return {
    isGift: false,
    hasDiscount,
    unitCurrent,
    unitOriginal: basePrice,
    lineCurrent,
    lineOriginal,
    hasLineStrike: hasDiscount || bogoFreeQty > 0,
    bogoFreeQty,
  };
};

export default function Cart() {
  const {
    shippingServiceCharges,
    vatTax,
    isLoading: isMenuLoading,
    error: isMenuError,
    currency,
  } = useMenu();
  const locale = useLocale();
  const isRtl = locale === "ar";
  const [error, setError] = useState(null);

  const {
    cartProducts,
    setCartProducts,
    totalPrice,
    freeShippingFlag,
    setCouponDataContext,
    removeGiftFromCart,
  } = useContextElement();

  const shippingCost =
    !isMenuLoading && !freeShippingFlag && shippingServiceCharges?.[0]
      ? parseFloat(shippingServiceCharges[0].price || 0)
      : 0;
  const serviceFee =
    !isMenuLoading && shippingServiceCharges?.[1]
      ? parseFloat(shippingServiceCharges[1].price || 0)
      : 0;
  const finalTotal =
    !isMenuLoading && shippingServiceCharges
      ? (totalPrice + shippingCost + serviceFee).toFixed(2)
      : "0.00";

  useEffect(() => {
    setCouponDataContext(null);
    removeGiftFromCart(null, null, "foc");
  }, []);

  useEffect(() => {
    if (isMenuLoading || !cartProducts.length) return;

    const scriptId = "tabby-promo-script";
    const scriptSrc = "https://checkout.tabby.ai/tabby-promo.js";

    const initTabby = () => {
      if (
        document.getElementById("TabbyPromo") &&
        window.TabbyPromo &&
        typeof window.TabbyPromo === "function"
      ) {
        try {
          new window.TabbyPromo({
            selector: "#TabbyPromo",
            currency: "AED",
            price: finalTotal,
            lang: locale,
            source: "cart",
            publicKey: process.env.NEXT_PUBLIC_TABBY_PUBLIC_KEY,
            merchantCode: "APM",
          });
        } catch {
          // ignore widget init errors
        }
      }
    };

    let script = document.getElementById(scriptId);

    if (!script) {
      script = document.createElement("script");
      script.src = scriptSrc;
      script.id = scriptId;
      script.async = true;
      document.body.appendChild(script);
      script.onload = initTabby;
    } else if (typeof window.TabbyPromo === "function") {
      initTabby();
    } else {
      script.onload = initTabby;
    }

    return () => {
      if (script) script.removeEventListener("load", initTabby);
    };
  }, [finalTotal, currency, locale, isMenuLoading, cartProducts.length]);

  const setQuantity = (id, quantity, productQty, maxOrderQty) => {
    if (quantity < 1) return;

    const stockLimit = Number(productQty || 0);
    const maxLimit =
      maxOrderQty && Number(maxOrderQty) > 0 ? Number(maxOrderQty) : stockLimit;

    const withinStock = quantity >= 1 && quantity <= stockLimit;
    const withinLimit = quantity <= maxLimit;

    if (withinStock && withinLimit) {
      setError(null);

      const items = [...cartProducts];
      const itemIndex = items.findIndex(
        (elm) => elm.product_id == id && !elm.is_gift_card && !elm.is_gift
      );

      if (itemIndex !== -1) {
        items[itemIndex] = {
          ...items[itemIndex],
          quantity,
        };
      }

      const giftItemIndex = items.findIndex(
        (elm) =>
          elm.product_id == id &&
          elm.is_gift &&
          elm.selection_rule !== "least_expensive" &&
          elm.type !== "foc" &&
          elm.type !== "bogo"
      );

      if (giftItemIndex !== -1) {
        items[giftItemIndex] = {
          ...items[giftItemIndex],
          quantity,
        };
      }

      setCartProducts(items);
    } else {
      setError(
        !withinStock
          ? isRtl
            ? "الكمية المطلوبة تتجاوز المخزون المتاح."
            : "Requested quantity exceeds available stock."
          : isRtl
          ? `الحد الأقصى المسموح به لهذا المنتج هو ${maxLimit}.`
          : `Maximum allowed quantity for this item is ${maxLimit}.`
      );
    }
  };

  const removeItem = (id, uniqueKey = null, isGift = false, campaign = null) => {
    setError(null);
    setCartProducts((prev) =>
      prev.filter((elm) => {
        if (uniqueKey) return elm.unique_key !== uniqueKey;
        if (isGift) {
          return !(
            Boolean(elm.is_gift) &&
            String(elm.product_id) === String(id) &&
            (campaign ? elm.campaign === campaign : true)
          );
        }
        return elm.product_id !== id || elm.is_gift;
      })
    );
  };

  if (isMenuLoading) {
    return (
      <div>
        <Pagination1 />
      </div>
    );
  }

  if (isMenuError) {
    return <div>{isMenuError}</div>;
  }

  const currentUTC = new Date();
  const currentGST = new Date(currentUTC.getTime() + 4 * 60 * 60 * 1000);
  const currentDateTime = currentGST.toISOString().slice(0, 19).replace("T", " ");

  const vatRate = parseFloat(vatTax?.percentage || 0) / 100;
  const calculateVatForAmount = (amount) => amount - amount / (1 + vatRate);
  const totalVat = (
    calculateVatForAmount(totalPrice) +
    calculateVatForAmount(shippingCost) +
    calculateVatForAmount(serviceFee)
  ).toFixed(2);

  const totalItemQty = cartProducts.reduce(
    (sum, item) => sum + Number(item.quantity || 1),
    0
  );

  const freeShippingThreshold = parseFloat(shippingServiceCharges?.[3]?.price || 0);
  const remainingForFreeShipping =
    freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - totalPrice) : 0;
  const freeShippingPercent =
    freeShippingThreshold > 0
      ? Math.min(100, (totalPrice / freeShippingThreshold) * 100)
      : 0;
  const isFreeShippingQualified =
    freeShippingFlag || (freeShippingThreshold > 0 && remainingForFreeShipping <= 0);

  return (
    <div className={styles.cartRoot} dir={isRtl ? "rtl" : "ltr"}>
      {cartProducts.length ? (
        <>
          <div className={styles.promoBannerWrap}>
            <BogoProgress />
          </div>

          <div className={styles.layoutGrid}>
            {/* 70% Desktop Main Column */}
            <div className={styles.mainCol}>
              <section className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                  <div className={styles.sectionTitleGroup}>
                    <h2 className={styles.sectionTitle}>
                      {isRtl ? "المنتجات" : "Items"}
                    </h2>
                    <span className={styles.itemCountMeta}>({totalItemQty})</span>
                  </div>

                  <Link href={`/${locale}/shop`} className={styles.headerLink}>
                    {isRtl ? "متابعة التسوق" : "Continue shopping"}
                  </Link>
                </div>

                {freeShippingThreshold > 0 && (
                  <div
                    className={`${styles.shippingBarCard} ${
                      isFreeShippingQualified ? styles.shippingBarUnlocked : ""
                    }`}
                  >
                    {isFreeShippingQualified ? (
                      <p className={styles.shippingBarText}>
                        {isRtl
                          ? "التوصيل المجاني متاح لطلبك."
                          : "Free delivery unlocked."}
                      </p>
                    ) : (
                      <>
                        <p className={styles.shippingBarText}>
                          {isRtl ? (
                            <>
                              أضف{" "}
                              <span className={styles.shippingAmountHighlight}>
                                {remainingForFreeShipping.toFixed(2)} {currency.symbol}
                              </span>{" "}
                              للحصول على توصيل مجاني.
                            </>
                          ) : (
                            <>
                              Add{" "}
                              <span className={styles.shippingAmountHighlight}>
                                {remainingForFreeShipping.toFixed(2)} {currency.symbol}
                              </span>{" "}
                              for free delivery.
                            </>
                          )}
                        </p>
                        <div className={styles.shippingTrack} aria-hidden="true">
                          <div
                            className={styles.shippingFill}
                            style={{ width: `${freeShippingPercent}%` }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}

                {error && (
                  <div className={styles.alertError} role="alert">
                    <span>{error}</span>
                    <button
                      type="button"
                      className={styles.alertDismissBtn}
                      onClick={() => setError(null)}
                      aria-label={isRtl ? "إغلاق التنبيه" : "Dismiss alert"}
                    >
                      <CloseIcon size={14} />
                    </button>
                  </div>
                )}

                <div className={styles.tableHeader} aria-hidden="true">
                  <span>{isRtl ? "المنتج" : "Product"}</span>
                  <span>{isRtl ? "السعر" : "Price"}</span>
                  <span className={styles.colHeaderCenter}>
                    {isRtl ? "الكمية" : "Quantity"}
                  </span>
                  <span className={styles.colHeaderEnd}>
                    {isRtl ? "المجموع" : "Subtotal"}
                  </span>
                  <span />
                </div>

                <div className={styles.itemList}>
                  {cartProducts.map((elm, i) => {
                    const decodedName = he.decode(elm.product_name || "");
                    const productHref = getProductHref(elm, locale);
                    const imgSrc = getCartItemImage(elm);
                    const pricing = getItemPricing(elm, currentDateTime);
                    const rowKey =
                      elm.unique_key ||
                      `${elm.product_id}-${elm.is_gift ? "gift" : "paid"}-${i}`;

                    const thumbImgNode = (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgSrc}
                        alt={decodedName || "Product"}
                        className={styles.thumbImg}
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = "/assets/images/ahmed-favicon.png";
                        }}
                      />
                    );

                    return (
                      <div key={rowKey} className={styles.itemRow}>
                        {/* Product Thumbnail + Details */}
                        <div className={styles.productLead}>
                          {productHref ? (
                            <Link href={productHref} className={styles.thumbLink}>
                              {thumbImgNode}
                            </Link>
                          ) : (
                            <div className={styles.thumbStatic}>{thumbImgNode}</div>
                          )}

                          <div className={styles.productBody}>
                            <div className={styles.productTitleRow}>
                              <div className={styles.productTitleGroup}>
                                {productHref ? (
                                  <Link
                                    href={productHref}
                                    className={styles.productTitleLink}
                                  >
                                    {decodedName}
                                  </Link>
                                ) : (
                                  <h3 className={styles.productTitle}>{decodedName}</h3>
                                )}

                                {elm.is_gift_card && (
                                  <span className={styles.itemTag}>
                                    {isRtl ? "بطاقة هدية" : "Gift card"}
                                  </span>
                                )}

                                {elm.is_gift && (
                                  <span
                                    className={`${styles.itemTag} ${styles.itemTagGift}`}
                                  >
                                    {isRtl ? "هدية مجانية" : "Free gift"}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                className={styles.mobileRemoveBtn}
                                onClick={() =>
                                  removeItem(
                                    elm.product_id,
                                    elm.unique_key,
                                    Boolean(elm.is_gift),
                                    elm.campaign
                                  )
                                }
                                aria-label={
                                  isRtl
                                    ? `إزالة ${decodedName}`
                                    : `Remove ${decodedName}`
                                }
                              >
                                <CloseIcon size={15} />
                              </button>
                            </div>

                            {elm.is_gift_card && elm.meta && (
                              <div className={styles.giftMetaList}>
                                {elm.meta.recipient_name && (
                                  <span>
                                    <span className={styles.giftMetaLabel}>
                                      {isRtl ? "إلى:" : "To:"}
                                    </span>{" "}
                                    {elm.meta.recipient_name}
                                  </span>
                                )}
                                {elm.meta.recipient_email && (
                                  <span>
                                    <span className={styles.giftMetaLabel}>
                                      {isRtl ? "البريد:" : "Email:"}
                                    </span>{" "}
                                    {elm.meta.recipient_email}
                                  </span>
                                )}
                                {elm.meta.message && (
                                  <span>
                                    <span className={styles.giftMetaLabel}>
                                      {isRtl ? "الرسالة:" : "Note:"}
                                    </span>{" "}
                                    {elm.meta.message}
                                  </span>
                                )}
                              </div>
                            )}

                            {pricing.bogoFreeQty > 0 && (
                              <p className={styles.bogoItemNote}>
                                {isRtl
                                  ? `${pricing.bogoFreeQty} مجاناً ضمن العرض`
                                  : `${pricing.bogoFreeQty} free with offer`}
                              </p>
                            )}

                            {/* Mobile Unit Price */}
                            <div className={styles.mobileUnitPrice}>
                              {pricing.isGift ? (
                                <>
                                  <span className={styles.priceFree}>
                                    {isRtl ? "مجاني" : "Free"}
                                  </span>
                                  {pricing.unitOriginal > 0 && (
                                    <span className={styles.priceOld}>
                                      {pricing.unitOriginal.toFixed(2)} {currency.symbol}
                                    </span>
                                  )}
                                </>
                              ) : pricing.hasDiscount ? (
                                <>
                                  <span className={styles.priceSale}>
                                    {pricing.unitCurrent.toFixed(2)} {currency.symbol}
                                  </span>
                                  <span className={styles.priceOld}>
                                    {pricing.unitOriginal.toFixed(2)} {currency.symbol}
                                  </span>
                                </>
                              ) : (
                                <span className={styles.priceCurrent}>
                                  {pricing.unitCurrent.toFixed(2)} {currency.symbol}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Desktop Unit Price Column */}
                        <div className={styles.unitPriceCell}>
                          {pricing.isGift ? (
                            <>
                              <span className={styles.priceFree}>
                                {isRtl ? "مجاني" : "Free"}
                              </span>
                              {pricing.unitOriginal > 0 && (
                                <span className={styles.priceOld}>
                                  {pricing.unitOriginal.toFixed(2)} {currency.symbol}
                                </span>
                              )}
                            </>
                          ) : pricing.hasDiscount ? (
                            <>
                              <span className={styles.priceSale}>
                                {pricing.unitCurrent.toFixed(2)} {currency.symbol}
                              </span>
                              <span className={styles.priceOld}>
                                {pricing.unitOriginal.toFixed(2)} {currency.symbol}
                              </span>
                            </>
                          ) : (
                            <span className={styles.priceCurrent}>
                              {pricing.unitCurrent.toFixed(2)} {currency.symbol}
                            </span>
                          )}
                        </div>

                        {/* Quantity + Line Subtotal (Mobile bottom row / Desktop columns 3 & 4) */}
                        <div className={styles.itemActionsWrap}>
                          <div className={styles.qtyCell}>
                            {!elm.is_gift && !elm.is_gift_card ? (
                              <div className={styles.qtyStepper}>
                                <button
                                  type="button"
                                  className={styles.qtyStepBtn}
                                  disabled={elm.quantity <= 1}
                                  onClick={() =>
                                    setQuantity(
                                      elm.product_id,
                                      elm.quantity - 1,
                                      elm.product_qty,
                                      elm?.maximum_order_quantity
                                    )
                                  }
                                  aria-label={
                                    isRtl ? "تقليل الكمية" : "Decrease quantity"
                                  }
                                >
                                  -
                                </button>
                                <span className={styles.qtyValue}>{elm.quantity}</span>
                                <button
                                  type="button"
                                  className={styles.qtyStepBtn}
                                  onClick={() =>
                                    setQuantity(
                                      elm.product_id,
                                      elm.quantity + 1,
                                      elm.product_qty,
                                      elm?.maximum_order_quantity
                                    )
                                  }
                                  aria-label={
                                    isRtl ? "زيادة الكمية" : "Increase quantity"
                                  }
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <span className={styles.fixedQtyBadge}>
                                {isRtl ? `الكمية: ${elm.quantity}` : `Qty: ${elm.quantity}`}
                              </span>
                            )}
                          </div>

                          <div className={styles.subtotalCell}>
                            {pricing.isGift ? (
                              <>
                                <span className={styles.priceFree}>
                                  {isRtl ? "مجاني" : "Free"}
                                </span>
                                {pricing.hasLineStrike && (
                                  <span className={styles.priceOld}>
                                    {pricing.lineOriginal.toFixed(2)} {currency.symbol}
                                  </span>
                                )}
                              </>
                            ) : (
                              <>
                                <span className={styles.priceCurrent}>
                                  {pricing.lineCurrent.toFixed(2)} {currency.symbol}
                                </span>
                                {pricing.hasLineStrike && (
                                  <span className={styles.priceOld}>
                                    {pricing.lineOriginal.toFixed(2)} {currency.symbol}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Desktop Remove Column */}
                        <div className={styles.desktopRemoveCell}>
                          <button
                            type="button"
                            className={styles.desktopRemoveBtn}
                            onClick={() =>
                              removeItem(
                                elm.product_id,
                                elm.unique_key,
                                Boolean(elm.is_gift),
                                elm.campaign
                              )
                            }
                            aria-label={
                              isRtl ? `إزالة ${decodedName}` : `Remove ${decodedName}`
                            }
                          >
                            <CloseIcon size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Complete Your Order Add-ons (shared with Checkout) */}
              <div className={styles.upsellBlock}>
                <CompleteOrderSlider />
              </div>
            </div>

            {/* 30% Sticky Desktop Summary Column */}
            <aside className={styles.asideCol}>
              <div className={styles.summaryCard}>
                <div className={styles.summaryHeader}>
                  <h2 className={styles.summaryTitle}>
                    {isRtl ? "ملخص الطلب" : "Order summary"}
                  </h2>
                </div>

                <div className={styles.ledgerRows}>
                  <div className={styles.ledgerRow}>
                    <span>{isRtl ? "المجموع الفرعي" : "Subtotal"}</span>
                    <span className={styles.ledgerValue}>
                      {totalPrice.toFixed(2)} {currency.symbol}
                    </span>
                  </div>

                  <div className={styles.ledgerRow}>
                    <span>{isRtl ? "الشحن" : "Shipping"}</span>
                    {freeShippingFlag ? (
                      <span className={styles.freeShipText}>
                        {isRtl ? "مجاني" : "Free"}
                      </span>
                    ) : (
                      <span className={styles.ledgerValue}>
                        {shippingCost.toFixed(2)} {currency.symbol}
                      </span>
                    )}
                  </div>

                  <div className={styles.ledgerRow}>
                    <span>{isRtl ? "رسوم الخدمة" : "Service fee"}</span>
                    <span className={styles.ledgerValue}>
                      {serviceFee.toFixed(2)} {currency.symbol}
                    </span>
                  </div>

                  <div className={styles.ledgerDivider} />

                  <div className={styles.ledgerTotalRow}>
                    <span className={styles.ledgerTotalLabel}>
                      {isRtl ? "الإجمالي" : "Total"}
                    </span>
                    <div className={styles.ledgerTotalRight}>
                      <span className={styles.ledgerTotalAmount}>
                        {finalTotal} {currency.symbol}
                      </span>
                      <span className={styles.ledgerVatNote}>
                        {isRtl
                          ? `شامل ضريبة القيمة المضافة (${totalVat} ${currency.symbol})`
                          : `Includes ${totalVat} ${currency.symbol} VAT`}
                      </span>
                    </div>
                  </div>
                </div>

                <p className={styles.promoCheckoutNote}>
                  {isRtl
                    ? "يمكنك إضافة رمز الخصم في صفحة الدفع."
                    : "Promo codes can be applied at checkout."}
                </p>

                <div className={styles.installmentStack}>
                  <div id="TabbyPromo" className={styles.tabbySlot} />
                  <TamaraWidget
                    amount={finalTotal}
                    inlineType="5"
                    inlineVariant="outlined"
                  />
                </div>

                <div className={styles.ctaDock}>
                  <div className={styles.ctaDockRow}>
                    <div className={styles.ctaDockMobilePrice}>
                      <span className={styles.ctaDockPriceLabel}>
                        {isRtl ? "الإجمالي" : "Total"}
                      </span>
                      <span className={styles.ctaDockPriceValue}>
                        {finalTotal} {currency.symbol}
                      </span>
                    </div>

                    <Link
                      href={`/${locale}/shop-checkout`}
                      className={styles.checkoutBtn}
                    >
                      {isRtl ? "المتابعة للدفع" : "Proceed to checkout"}
                    </Link>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </>
      ) : (
        <div className={styles.emptyStateCard}>
          <h2 className={styles.emptyStateTitle}>
            {isRtl ? "حقيبة التسوق فارغة" : "Your bag is empty."}
          </h2>
          <Link href={`/${locale}/shop`} className={styles.emptyShopLink}>
            {isRtl ? "متابعة التسوق" : "Continue shopping"}
          </Link>
        </div>
      )}
    </div>
  );
}
