"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import he from "he";
import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import { useUser } from "@/context/UserContext";
import styles from "./OrderThankYou.module.css";

const IMG_BASE = process.env.NEXT_PUBLIC_API_URL;

const CheckIcon = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CloseIcon = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const ChevronDownIcon = ({ className = "" }) => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const StarIcon = ({ filled }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </svg>
);

const isTruthyFlag = (value) =>
  Boolean(
    value &&
      value !== "0" &&
      value !== 0 &&
      String(value).toLowerCase() !== "false"
  );

const getOrderItemPricing = (item) => {
  const qty = Math.max(1, Number(item?.qty || item?.quantity || 1));
  const isGift =
    isTruthyFlag(item?.is_gift) ||
    isTruthyFlag(item?.is_free) ||
    String(item?.type || "").toLowerCase() === "foc" ||
    Number(item?.bogo_free_qty || 0) >= qty;

  const rawPrice = parseFloat(item?.price || 0);
  const hasVatField =
    item?.vat !== undefined && item?.vat !== null && item?.vat !== "";
  const vatPct = hasVatField ? parseFloat(item.vat || 0) : 0;

  // Reconstruct VAT-inclusive regular unit price cleanly from ex-VAT DB price
  const rawUnitInclVat = hasVatField ? rawPrice * (1 + vatPct / 100) : rawPrice;
  const unitOriginal =
    Math.abs(rawUnitInclVat - Math.round(rawUnitInclVat)) < 0.01
      ? Math.round(rawUnitInclVat)
      : Number(rawUnitInclVat.toFixed(2));
  let originalLine = Number((unitOriginal * qty).toFixed(2));

  if (isGift) {
    return {
      isGift: true,
      hasDiscount: originalLine > 0,
      originalLine,
      finalLine: 0,
    };
  }

  const hasGrossAmount =
    item?.gross_amount !== undefined &&
    item?.gross_amount !== null &&
    item?.gross_amount !== "";
  const grossAmount = hasGrossAmount ? parseFloat(item.gross_amount || 0) : null;

  let finalLine = grossAmount !== null ? grossAmount : originalLine;

  // 1) Percentage discount (discount_percent)
  const discountPercent = parseFloat(item?.discount_percent || 0);
  if (discountPercent > 0) {
    const percentDiscounted = Number(
      (originalLine * (1 - discountPercent / 100)).toFixed(2)
    );
    finalLine =
      grossAmount !== null
        ? Math.min(grossAmount, percentDiscounted)
        : percentDiscounted;
  }

  // 2) Item-level coupon object
  if (item?.coupon && parseFloat(item.coupon.value || 0) > 0) {
    const couponVal = parseFloat(item.coupon.value || 0);
    const couponDiscounted =
      item.coupon.coupon_type === "amount"
        ? Math.max(0, Number((originalLine - couponVal * qty).toFixed(2)))
        : Number((originalLine * (1 - couponVal / 100)).toFixed(2));
    finalLine =
      grossAmount !== null
        ? Math.min(grossAmount, couponDiscounted)
        : couponDiscounted;
  }

  // 3) Client-side Context discount object (OrderCompleted flow)
  if (!hasGrossAmount && item?.discount) {
    if (item.discount.discount_type === "percent") {
      finalLine = Number(
        (
          originalLine *
          (1 - parseFloat(item.discount.value || 0) / 100)
        ).toFixed(2)
      );
    } else if (item.discount.discount_type === "amount") {
      const discountedUnit =
        item.discount.final_price != null
          ? parseFloat(item.discount.final_price)
          : Math.max(0, unitOriginal - parseFloat(item.discount.value || 0));
      finalLine = Number((discountedUnit * qty).toFixed(2));
    }
  }

  // 4) Fallback if unit price was stored post-discount alongside discount_amount
  const discountAmount = parseFloat(item?.discount_amount || 0);
  if (discountAmount > 0 && originalLine <= finalLine + 0.05) {
    originalLine = Number((finalLine + discountAmount).toFixed(2));
  }

  const hasDiscount = originalLine > finalLine + 0.05 * qty;

  return {
    isGift: false,
    hasDiscount,
    originalLine,
    finalLine,
  };
};

const isFreeOrderItem = (item, pricing = getOrderItemPricing(item)) =>
  pricing.isGift || pricing.finalLine <= 0;

const getFeeWithVat = (exVatAmount, explicitVatAmount, vatRatePct = 5) => {
  const base = parseFloat(exVatAmount || 0);
  if (Number.isNaN(base) || base <= 0) return 0;

  const explicitVat =
    explicitVatAmount !== undefined &&
    explicitVatAmount !== null &&
    explicitVatAmount !== ""
      ? parseFloat(explicitVatAmount)
      : null;

  const gross =
    explicitVat !== null && !Number.isNaN(explicitVat) && explicitVat > 0
      ? base + explicitVat
      : base * (1 + vatRatePct / 100);

  return Math.abs(gross - Math.round(gross)) < 0.02
    ? Math.round(gross)
    : Number(gross.toFixed(2));
};

export default function OrderThankYouSection({
  orderDetails: initialOrderDetails,
  initialOrderCode,
}) {
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { currency, vatTax } = useMenu();
  const { setCartProducts } = useContextElement();
  const { user } = useUser();

  const [orderData, setOrderData] = useState(initialOrderDetails || null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [copied, setCopied] = useState(false);

  // Inline Product Review States
  const [activeReviewProductId, setActiveReviewProductId] = useState(null);
  const [ratingMap, setRatingMap] = useState({});
  const [hoverRatingMap, setHoverRatingMap] = useState({});
  const [commentMap, setCommentMap] = useState({});
  const [submittingMap, setSubmittingMap] = useState({});
  const [reviewErrorMap, setReviewErrorMap] = useState({});
  const [reviewedProductIds, setReviewedProductIds] = useState(
    initialOrderDetails?.reviewed_product_ids || []
  );
  const [reviewSuccessMap, setReviewSuccessMap] = useState({});

  // Website Feedback States
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [hoverFeedbackRating, setHoverFeedbackRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState("");
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState(null);

  const isPollingRef = useRef(false);
  const hasFiredPurchase = useRef(false);

  useEffect(() => {
    if (orderData?.reviewed_product_ids) {
      setReviewedProductIds((prev) => [
        ...new Set([...prev, ...orderData.reviewed_product_ids]),
      ]);
    }
  }, [orderData?.reviewed_product_ids]);

  // Polling for online payment confirmation (skips for COD or completed)
  useEffect(() => {
    const finalStatuses = ["completed", "failed", "canceled"];

    if (orderData?.payment_method === "cod") {
      setIsVerifying(false);
      return;
    }

    if (orderData && !finalStatuses.includes(orderData.payment_status)) {
      setIsVerifying(true);

      const pollInterval = setInterval(async () => {
        if (isPollingRef.current) return;
        isPollingRef.current = true;

        try {
          const response = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}api/orderDetails`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                order_number: initialOrderCode || orderData.order_id,
              }),
            }
          );

          if (response.ok) {
            const updatedData = await response.json();
            if (finalStatuses.includes(updatedData.payment_status)) {
              setOrderData(updatedData);
              setIsVerifying(false);
              clearInterval(pollInterval);
            }
          }
        } catch {
          // ignore transient poll failures
        } finally {
          isPollingRef.current = false;
        }
      }, 10000);

      const timeoutId = setTimeout(() => {
        clearInterval(pollInterval);
        setIsVerifying(false);
      }, 50000);

      return () => {
        clearInterval(pollInterval);
        clearTimeout(timeoutId);
      };
    } else {
      setIsVerifying(false);
    }
  }, [orderData?.payment_status, orderData?.payment_method, initialOrderCode]);

  // Fire analytics purchase event once order is confirmed
  useEffect(() => {
    if (!orderData || hasFiredPurchase.current) return;

    const isConfirmed =
      orderData.payment_status === "completed" ||
      orderData.payment_method === "cod" ||
      orderData.status === "processing" ||
      orderData.status === "completed";

    if (isConfirmed && orderData.order_id && Array.isArray(orderData.products)) {
      hasFiredPurchase.current = true;

      localStorage.removeItem("cartList");
      setCartProducts([]);

      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: "purchase",
        ecommerce: {
          transaction_id: orderData.order_id,
          affiliation: "Ahmed Al Maghribi Perfumes Online",
          value: parseFloat(orderData.total || 0),
          currency: currency?.code || "AED",
          items: orderData.products.map((item) => {
            const isFree = isFreeOrderItem(item);
            return {
              item_id: item.product_id?.toString() || item.id?.toString(),
              item_name: item.product_name ? he.decode(item.product_name) : "",
              price: isFree ? 0 : parseFloat(item.price || 0),
              quantity: item.qty || item.quantity || 1,
            };
          }),
        },
      });

      if (typeof window.fbq === "function") {
        window.fbq("track", "Purchase", {
          content_ids: orderData.products.map((item) =>
            (item.product_id || item.id)?.toString()
          ),
          content_type: "product",
          contents: orderData.products.map((item) => ({
            id: (item.product_id || item.id)?.toString(),
            quantity: item.qty || 1,
          })),
          value: parseFloat(orderData.total || 0),
          currency: currency?.code || "AED",
          order_id: orderData.order_id,
        });
      }
    }
  }, [orderData, currency, setCartProducts]);

  const handleCopyCode = () => {
    if (!orderData?.order_id) return;
    navigator.clipboard.writeText(orderData.order_id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const toggleReviewDrawer = (productId) => {
    setReviewErrorMap((prev) => ({ ...prev, [productId]: null }));
    setActiveReviewProductId((prev) => (prev === productId ? null : productId));
  };

  const handleProductReviewSubmit = async (e, productId) => {
    e.preventDefault();
    const star = ratingMap[productId] || 5;
    const comment = (commentMap[productId] || "").trim();

    if (!comment) {
      setReviewErrorMap((prev) => ({
        ...prev,
        [productId]: isRtl
          ? "يرجى كتابة تعليق قصير قبل الإرسال."
          : "Please enter a short review before submitting.",
      }));
      return;
    }

    setReviewErrorMap((prev) => ({ ...prev, [productId]: null }));
    setSubmittingMap((prev) => ({ ...prev, [productId]: true }));

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}api/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: productId,
          order_id: orderData.id || orderData.order_id,
          star,
          comment,
          customer_name: orderData.customer_name || user?.name || "Customer",
          customer_email: orderData.customer_email || user?.email || "",
          customer_phone: orderData.customer_phone || user?.phone || "",
          customer_id: user?.id || null,
        }),
      });

      const resData = await response.json();

      if (response.ok) {
        setReviewedProductIds((prev) => [...prev, productId]);
        setReviewSuccessMap((prev) => ({ ...prev, [productId]: true }));
        setActiveReviewProductId(null);
      } else {
        setReviewErrorMap((prev) => ({
          ...prev,
          [productId]:
            resData.message ||
            (isRtl ? "تعذر إرسال التقييم." : "Could not submit review."),
        }));
      }
    } catch {
      setReviewErrorMap((prev) => ({
        ...prev,
        [productId]: isRtl
          ? "خطأ في الاتصال. يرجى المحاولة مرة أخرى."
          : "Network error. Please try again.",
      }));
    } finally {
      setSubmittingMap((prev) => ({ ...prev, [productId]: false }));
    }
  };

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (feedbackRating === 0) {
      setFeedbackError(
        isRtl ? "يرجى اختيار تقييم بالنجوم." : "Please select a star rating."
      );
      return;
    }

    setFeedbackError(null);
    setFeedbackSubmitting(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}api/submitReview`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            order_id: orderData.id || orderData.order_id,
            customer_name: orderData.customer_name || user?.name || "Customer",
            star: feedbackRating,
            comment: feedbackComment,
          }),
        }
      );

      if (response.ok) {
        setFeedbackSubmitted(true);
      } else {
        const errData = await response.json();
        setFeedbackError(
          errData.message ||
            (isRtl ? "تعذر إرسال الملاحظات." : "Could not submit feedback.")
        );
      }
    } catch {
      setFeedbackError(
        isRtl
          ? "خطأ في الاتصال. يرجى المحاولة مرة أخرى."
          : "Network error. Please try again."
      );
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const formatOrderCode = (code) => {
    if (!code) return "";
    return code.startsWith("#") ? code : `#${code}`;
  };

  const getPaymentMethodLabel = (method) => {
    if (!method) return isRtl ? "دفع إلكتروني" : "Online payment";
    const m = method.toLowerCase();
    if (m === "cod") return isRtl ? "الدفع عند الاستلام" : "Cash on delivery";
    if (m === "paytabs")
      return isRtl ? "بطاقة ائتمان أو خصم مباشر" : "Credit or debit card";
    if (m === "tabby") return isRtl ? "تابي (4 دفعات)" : "Tabby (4 payments)";
    if (m === "tamara") return isRtl ? "تمارا (تقسيم الدفعات)" : "Tamara";
    return method.toUpperCase();
  };

  const getOrderCampaign = () => {
    const rawVal =
      orderData?.campaign ||
      orderData?.campaign_name ||
      orderData?.campaign_slug ||
      initialOrderDetails?.campaign ||
      initialOrderDetails?.campaign_name ||
      initialOrderDetails?.campaign_slug ||
      orderData?.products
        ?.map((p) => p?.campaign || p?.bogo_campaign || p?.campaign_name)
        .find(Boolean) ||
      initialOrderDetails?.products
        ?.map((p) => p?.campaign || p?.bogo_campaign || p?.campaign_name)
        .find(Boolean) ||
      "";

    if (typeof rawVal === "string") return rawVal;
    if (typeof rawVal === "object" && rawVal !== null) {
      return rawVal.slug || rawVal.name || rawVal.campaign || "";
    }
    return String(rawVal || "");
  };

  const detectedCampaign = getOrderCampaign()
    .toLowerCase()
    .trim()
    .replace(/[_\s]+/g, "-");
  const isAuricCampaign =
    detectedCampaign === "oud-roses-auric" ||
    detectedCampaign.includes("oud-roses-auric");

  const estimatedDeliveryText = isAuricCampaign
    ? isRtl
      ? "5 إلى 7 أيام"
      : "5 to 7 days"
    : isRtl
    ? "1 إلى 3 أيام"
    : "1 to 3 days";

  const getRatingDescription = (star) => {
    if (isRtl) {
      switch (star) {
        case 5:
          return "ممتاز (5/5)";
        case 4:
          return "جيد جداً (4/5)";
        case 3:
          return "متوسط (3/5)";
        case 2:
          return "مقبول (2/5)";
        case 1:
          return "ضعيف (1/5)";
        default:
          return "اختر التقييم";
      }
    }
    switch (star) {
      case 5:
        return "5 / 5";
      case 4:
        return "4 / 5";
      case 3:
        return "3 / 5";
      case 2:
        return "2 / 5";
      case 1:
        return "1 / 5";
      default:
        return "Select rating";
    }
  };

  if (!orderData || !orderData.order_id) {
    return (
      <div className={styles.thankYouRoot} dir={isRtl ? "rtl" : "ltr"}>
        <div className={styles.stateCard}>
          <h2 className={styles.stateTitle}>
            {isRtl ? "لم يتم العثور على الطلب" : "Order not found"}
          </h2>
          <p className={styles.stateSubtitle}>
            {isRtl
              ? "تعذر العثور على تفاصيل هذا الطلب."
              : "We could not find details for this order."}
          </p>
          <Link href={`/${locale}/shop`} className={styles.primaryActionLink}>
            {isRtl ? "متابعة التسوق" : "Continue shopping"}
          </Link>
        </div>
      </div>
    );
  }

  const isFailed =
    orderData?.payment_status === "failed" ||
    orderData?.payment_status === "canceled" ||
    orderData?.status === "canceled" ||
    orderData?.status === "failed";

  const currencySymbol = currency?.symbol || "AED";
  const parsedVatPct = parseFloat(
    orderData?.vat ?? vatTax?.percentage ?? 5
  );
  const feeVatPct =
    !Number.isNaN(parsedVatPct) && parsedVatPct > 0 ? parsedVatPct : 5;

  const shippingFeeInclVat = getFeeWithVat(
    orderData?.shipping_amount,
    orderData?.shipping_amount_vat,
    feeVatPct
  );
  const serviceFeeInclVat = getFeeWithVat(
    orderData?.service_amount,
    orderData?.service_amount_vat,
    feeVatPct
  );
  const codFeeInclVat = getFeeWithVat(
    orderData?.cod_charge,
    orderData?.cod_charge_vat,
    feeVatPct
  );

  return (
    <div className={styles.thankYouRoot} dir={isRtl ? "rtl" : "ltr"}>
      {/* Top Status Banner */}
      <div
        className={`${styles.statusBanner} ${
          isFailed ? styles.statusBannerFailed : ""
        }`}
      >
        <div className={styles.statusLead}>
          <span
            className={`${styles.statusIconCircle} ${
              isFailed ? styles.statusIconCircleFailed : ""
            }`}
          >
            {isFailed ? <CloseIcon size={15} /> : <CheckIcon size={15} />}
          </span>

          <div className={styles.statusTextGroup}>
            <h2
              className={`${styles.statusTitle} ${
                isFailed ? styles.statusTitleFailed : ""
              }`}
            >
              {isFailed
                ? isRtl
                  ? "تعذر إتمام الدفع"
                  : "Payment failed"
                : isRtl
                ? "تم استلام طلبك"
                : "Order received"}
            </h2>
            <p className={styles.statusSubtitle}>
              {isFailed
                ? isRtl
                  ? "لم يتم خصم أي مبلغ. منتجاتك لا تزال محفوظة في الحقيبة."
                  : "No charges were made. Your bag items are still saved."
                : isRtl
                ? "شكراً لطلبك. تم تأكيد تفاصيل طلبك أدناه."
                : "Thank you for your order. Your receipt and delivery details are below."}
            </p>
          </div>
        </div>

        <div className={styles.orderRefBox}>
          <span className={styles.orderRefText}>
            {isRtl ? "رقم الطلب" : "Order"} {formatOrderCode(orderData.order_id)}
          </span>
          <button
            type="button"
            className={styles.copyCodeBtn}
            onClick={handleCopyCode}
          >
            {copied ? (
              <>
                <CheckIcon size={12} />
                <span>{isRtl ? "تم النسخ" : "Copied"}</span>
              </>
            ) : (
              <span>{isRtl ? "نسخ" : "Copy"}</span>
            )}
          </button>
        </div>
      </div>

      {/* Verifying / Failed / Confirmed Body */}
      {isVerifying ? (
        <div className={styles.stateCard}>
          <div className={styles.verifySpinner} aria-hidden="true" />
          <h3 className={styles.stateTitle}>
            {isRtl ? "جاري التحقق من الدفع..." : "Confirming payment..."}
          </h3>
          <p className={styles.stateSubtitle}>
            {isRtl
              ? "يرجى الانتظار لحظات ريثما يتم تأكيد حالة الدفع مع البنك."
              : "Please wait a moment while your payment is confirmed with the bank."}
          </p>
        </div>
      ) : isFailed ? (
        <div className={`${styles.stateCard} ${styles.stateCardFailed}`}>
          <h3 className={styles.stateTitle}>
            {isRtl ? "لم تكتمل عملية الدفع" : "Payment could not be completed"}
          </h3>
          <p className={styles.stateSubtitle}>
            {isRtl
              ? "يمكنك العودة إلى صفحة الدفع لاختيار وسيلة دفع أخرى."
              : "Return to checkout to retry or select another payment method."}
          </p>
          <Link
            href={`/${locale}/shop-checkout`}
            className={styles.primaryActionLink}
          >
            {isRtl ? "العودة إلى الدفع" : "Return to checkout"}
          </Link>
        </div>
      ) : (
        <div className={styles.layoutGrid}>
          {/* 70% Main Column: Order Summary & Items */}
          <div className={styles.mainCol}>
            <div className={styles.orderCard}>
              {/* Order Metadata Strip */}
              <div className={styles.metaGrid}>
                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>
                    {isRtl ? "رقم الطلب" : "Order number"}
                  </span>
                  <span className={styles.metaValue}>
                    {formatOrderCode(orderData.order_id)}
                  </span>
                </div>

                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>
                    {isRtl ? "التاريخ" : "Date"}
                  </span>
                  <span className={styles.metaValue}>
                    {orderData.created_at
                      ? new Date(orderData.created_at).toLocaleDateString(
                          isRtl ? "ar-AE" : "en-AE",
                          {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          }
                        )
                      : new Date().toLocaleDateString(isRtl ? "ar-AE" : "en-AE", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                  </span>
                </div>

                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>
                    {isRtl ? "طريقة الدفع" : "Payment"}
                  </span>
                  <span className={styles.metaValue}>
                    {getPaymentMethodLabel(orderData.payment_method)}
                  </span>
                </div>

                <div className={styles.metaItem}>
                  <span className={styles.metaLabel}>
                    {isRtl ? "الحالة" : "Status"}
                  </span>
                  <div>
                    {orderData.payment_method === "cod" ? (
                      <span className={styles.statusTagCod}>
                        {isRtl ? "مؤكد (الدفع عند الاستلام)" : "Confirmed (COD)"}
                      </span>
                    ) : (
                      <span className={styles.statusTagConfirmed}>
                        {isRtl ? "تم الدفع" : "Paid"}
                      </span>
                    )}
                  </div>
                </div>

                <div className={`${styles.metaItem} ${styles.deliveryMetaItem}`}>
                  <span className={styles.metaLabel}>
                    {isRtl ? "التوصيل المتوقع" : "Estimated delivery"}
                  </span>
                  <span className={styles.metaValue}>{estimatedDeliveryText}</span>
                </div>
              </div>

              {/* Ordered Items */}
              <div className={styles.itemsSection}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>
                    {isRtl ? "المنتجات المطلوبة" : "Items ordered"}
                  </h3>
                </div>

                <div className={styles.itemList}>
                  {orderData.products?.map((item, index) => {
                    const productId = item.product_id || item.id;
                    const isReviewed =
                      reviewedProductIds.includes(productId) ||
                      Boolean(reviewSuccessMap[productId]);
                    const isOpen = activeReviewProductId === productId;
                    const rating = ratingMap[productId] || 5;
                    const hoverRating = hoverRatingMap[productId] || 0;
                    const isSubmitting = Boolean(submittingMap[productId]);
                    const reviewError = reviewErrorMap[productId];
                    const pricing = getOrderItemPricing(item);
                    const decodedName = item.product_name
                      ? he.decode(item.product_name)
                      : isRtl
                      ? "منتج"
                      : "Product";

                    const imgSrc = item.product_image
                      ? `${IMG_BASE}storage/${item.product_image}`
                      : "/assets/images/ahmed-favicon.png";

                    return (
                      <div key={productId || index} className={styles.itemBlock}>
                        <div className={styles.itemRow}>
                          <div className={styles.itemInfoLeft}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgSrc}
                              alt={decodedName}
                              className={styles.itemThumb}
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src =
                                  "/assets/images/ahmed-favicon.png";
                              }}
                            />

                            <div className={styles.itemDetails}>
                              <h4 className={styles.itemTitle}>{decodedName}</h4>

                              <div className={styles.itemMetaRow}>
                                <span className={styles.itemQty}>
                                  {isRtl
                                    ? `الكمية: ${item.qty || 1}`
                                    : `Qty: ${item.qty || 1}`}
                                </span>

                                {pricing.isGift ? (
                                  <>
                                    {pricing.hasDiscount && (
                                      <span className={styles.productOldPrice}>
                                        {pricing.originalLine.toFixed(2)}{" "}
                                        {currencySymbol}
                                      </span>
                                    )}
                                    <span className={styles.freeGiftTag}>
                                      {isRtl ? "هدية مجانية" : "Free gift"}
                                    </span>
                                  </>
                                ) : pricing.hasDiscount ? (
                                  <span className={styles.productPriceGroup}>
                                    <span className={styles.productOldPrice}>
                                      {pricing.originalLine.toFixed(2)}{" "}
                                      {currencySymbol}
                                    </span>
                                    <span className={styles.productCurrentPrice}>
                                      {pricing.finalLine.toFixed(2)}{" "}
                                      {currencySymbol}
                                    </span>
                                  </span>
                                ) : (
                                  <span className={styles.productCurrentPrice}>
                                    {pricing.finalLine.toFixed(2)} {currencySymbol}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className={styles.itemActions}>
                            {isReviewed ? (
                              <span className={styles.reviewedTag}>
                                <CheckIcon size={13} />
                                <span>
                                  {isRtl ? "تم إرسال التقييم" : "Reviewed"}
                                </span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                className={`${styles.reviewToggleBtn} ${
                                  isOpen ? styles.reviewToggleBtnActive : ""
                                }`}
                                onClick={() => toggleReviewDrawer(productId)}
                              >
                                <span>
                                  {isRtl ? "كتابة تقييم" : "Write a review"}
                                </span>
                                <ChevronDownIcon
                                  className={isOpen ? styles.chevronOpen : ""}
                                />
                              </button>
                            )}
                          </div>
                        </div>

                        {!isReviewed && isOpen && (
                          <div className={styles.reviewDrawer}>
                            <p className={styles.reviewRewardNote}>
                              {isRtl
                                ? "أضف تقييمك للحصول على رمز خصم لطلبك القادم."
                                : "Leave a review to receive a discount code for your next order."}
                            </p>

                            <form
                              onSubmit={(e) =>
                                handleProductReviewSubmit(e, productId)
                              }
                            >
                              <div className={styles.ratingRow}>
                                <div className={styles.ratingHeader}>
                                  <span>
                                    {isRtl ? "تقييمك للمنتج" : "Your rating"}
                                  </span>
                                  <span className={styles.ratingHint}>
                                    {getRatingDescription(hoverRating || rating)}
                                  </span>
                                </div>

                                <div className={styles.starRow}>
                                  {[1, 2, 3, 4, 5].map((starVal) => {
                                    const active =
                                      starVal <= (hoverRating || rating);
                                    return (
                                      <button
                                        key={starVal}
                                        type="button"
                                        className={`${styles.starBtn} ${
                                          active ? styles.starBtnActive : ""
                                        }`}
                                        onClick={() =>
                                          setRatingMap((prev) => ({
                                            ...prev,
                                            [productId]: starVal,
                                          }))
                                        }
                                        onMouseEnter={() =>
                                          setHoverRatingMap((prev) => ({
                                            ...prev,
                                            [productId]: starVal,
                                          }))
                                        }
                                        onMouseLeave={() =>
                                          setHoverRatingMap((prev) => ({
                                            ...prev,
                                            [productId]: 0,
                                          }))
                                        }
                                        aria-label={`Rate ${starVal} out of 5`}
                                      >
                                        <StarIcon filled={active} />
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <textarea
                                className={styles.textareaControl}
                                placeholder={
                                  isRtl
                                    ? "اكتب رأيك حول العطر وثباته..."
                                    : "Write your thoughts on this fragrance..."
                                }
                                rows={3}
                                value={commentMap[productId] || ""}
                                onChange={(e) => {
                                  setCommentMap((prev) => ({
                                    ...prev,
                                    [productId]: e.target.value,
                                  }));
                                  if (reviewError) {
                                    setReviewErrorMap((prev) => ({
                                      ...prev,
                                      [productId]: null,
                                    }));
                                  }
                                }}
                                required
                              />

                              {reviewError && (
                                <div className={styles.inlineError}>
                                  {reviewError}
                                </div>
                              )}

                              <div className={styles.drawerActions}>
                                <button
                                  type="button"
                                  className={styles.secondarySmallBtn}
                                  onClick={() => setActiveReviewProductId(null)}
                                >
                                  {isRtl ? "إلغاء" : "Cancel"}
                                </button>
                                <button
                                  type="submit"
                                  className={styles.primarySmallBtn}
                                  disabled={
                                    isSubmitting ||
                                    !(commentMap[productId] || "").trim()
                                  }
                                >
                                  {isSubmitting
                                    ? isRtl
                                      ? "جاري الإرسال..."
                                      : "Submitting..."
                                    : isRtl
                                    ? "إرسال التقييم"
                                    : "Submit review"}
                                </button>
                              </div>
                            </form>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Financial Breakdown Ledger */}
              <div className={styles.financialSection}>
                <div className={styles.ledgerBox}>
                  <div className={styles.ledgerRow}>
                    <span>{isRtl ? "المجموع الفرعي" : "Subtotal"}</span>
                    <span className={styles.ledgerValue}>
                      {parseFloat(orderData.sub_total || 0).toFixed(2)}{" "}
                      {currencySymbol}
                    </span>
                  </div>

                  <div className={styles.ledgerRow}>
                    <span>{isRtl ? "الشحن" : "Shipping"}</span>
                    {shippingFeeInclVat <= 0 ? (
                      <span className={styles.freeShippingText}>
                        {isRtl ? "مجاني" : "Free"}
                      </span>
                    ) : (
                      <span className={styles.ledgerValue}>
                        {shippingFeeInclVat.toFixed(2)}{" "}
                        {currencySymbol}
                      </span>
                    )}
                  </div>

                  {serviceFeeInclVat > 0 && (
                    <div className={styles.ledgerRow}>
                      <span>{isRtl ? "رسوم الخدمة" : "Service fee"}</span>
                      <span className={styles.ledgerValue}>
                        {serviceFeeInclVat.toFixed(2)}{" "}
                        {currencySymbol}
                      </span>
                    </div>
                  )}

                  {orderData.payment_method === "cod" &&
                    codFeeInclVat > 0 && (
                      <div className={styles.ledgerRow}>
                        <span>
                          {isRtl
                            ? "رسوم الدفع عند الاستلام"
                            : "Cash on delivery fee"}
                        </span>
                        <span className={styles.ledgerValue}>
                          {codFeeInclVat.toFixed(2)}{" "}
                          {currencySymbol}
                        </span>
                      </div>
                    )}

                  <div className={styles.ledgerDivider} />

                  <div className={styles.ledgerTotalRow}>
                    <span className={styles.ledgerTotalLabel}>
                      {isRtl ? "الإجمالي" : "Total"}
                    </span>
                    <div className={styles.ledgerTotalRight}>
                      <span className={styles.ledgerTotalAmount}>
                        {parseFloat(orderData.total || 0).toFixed(2)}{" "}
                        {currencySymbol}
                      </span>
                      <span className={styles.ledgerVatNote}>
                        {isRtl
                          ? `شامل ضريبة القيمة المضافة (${parseFloat(
                              orderData.tax_amount || orderData.vat_amount || 0
                            ).toFixed(2)} ${currencySymbol})`
                          : `Includes ${parseFloat(
                              orderData.tax_amount || orderData.vat_amount || 0
                            ).toFixed(2)} ${currencySymbol} VAT`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Navigation Links */}
            <div className={styles.actionRow}>
              <Link href={`/${locale}/shop`} className={styles.primaryActionLink}>
                {isRtl ? "متابعة التسوق" : "Continue shopping"}
              </Link>

              {user ? (
                <Link
                  href={`/${locale}/account_orders`}
                  className={styles.secondaryActionLink}
                >
                  {isRtl ? "عرض طلباتي" : "View orders"}
                </Link>
              ) : null}
            </div>
          </div>

          {/* 30% Sticky Right Column: Website Feedback */}
          <aside className={styles.asideCol}>
            <div className={styles.feedbackCard}>
              <div className={styles.feedbackHeader}>
                <h3 className={styles.feedbackTitle}>
                  {isRtl ? "تقييم تجربة التسوق" : "Website feedback"}
                </h3>
                <p className={styles.feedbackSubtitle}>
                  {isRtl
                    ? "كيف كانت تجربة الطلب والدفع اليوم؟"
                    : "Rate your ordering and checkout experience."}
                </p>
              </div>

              {feedbackSubmitted ? (
                <div className={styles.feedbackSuccessBox}>
                  {isRtl
                    ? "شكراً لمشاركتنا ملاحظاتك."
                    : "Thank you for your feedback."}
                </div>
              ) : (
                <form
                  onSubmit={handleFeedbackSubmit}
                  className={styles.feedbackForm}
                >
                  <div className={styles.feedbackStarRow}>
                    {[1, 2, 3, 4, 5].map((starVal) => {
                      const active =
                        starVal <= (hoverFeedbackRating || feedbackRating);
                      return (
                        <button
                          key={starVal}
                          type="button"
                          className={`${styles.starBtn} ${
                            active ? styles.starBtnActive : ""
                          }`}
                          onClick={() => {
                            setFeedbackRating(starVal);
                            if (feedbackError) setFeedbackError(null);
                          }}
                          onMouseEnter={() => setHoverFeedbackRating(starVal)}
                          onMouseLeave={() => setHoverFeedbackRating(0)}
                          aria-label={`Rate experience ${starVal} out of 5`}
                        >
                          <StarIcon filled={active} />
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    className={styles.textareaControl}
                    placeholder={
                      isRtl
                        ? "أخبرنا بملاحظاتك حول الموقع أو الدفع..."
                        : "Comments on search, speed, or checkout..."
                    }
                    rows={3}
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                  />

                  {feedbackError && (
                    <div className={styles.inlineError}>{feedbackError}</div>
                  )}

                  <button
                    type="submit"
                    className={styles.feedbackSubmitBtn}
                    disabled={
                      feedbackSubmitting ||
                      feedbackRating === 0 ||
                      feedbackComment.trim().length < 3
                    }
                  >
                    {feedbackSubmitting
                      ? isRtl
                        ? "جاري الإرسال..."
                        : "Submitting..."
                      : isRtl
                      ? "إرسال الملاحظات"
                      : "Submit feedback"}
                  </button>
                </form>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
