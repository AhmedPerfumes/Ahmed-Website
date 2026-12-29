import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  forwardRef,
  useImperativeHandle,
} from "react";
import { createPortal } from "react-dom";
import "./FreeGiftFeature.css";
import Image from "next/image";
import { useContextElement } from "@/context/Context";
import he from "he";
import { useUser } from "@/context/UserContext";
import { authFetch } from "@/lib/apiClient";
import { useLocale } from "next-intl";

export const isProductOutOfStock = (product, cartProducts = []) => {
  if (!product) return false;

  if (
    product.is_out_of_stock === true ||
    product.is_out_of_stock === 1 ||
    product.is_out_of_stock === "1" ||
    String(product.is_out_of_stock).toLowerCase() === "true"
  ) {
    return true;
  }

  if (String(product.stock_status || "").toLowerCase() === "out_of_stock") {
    return true;
  }

  const rawQty =
    product.product_qty !== undefined && product.product_qty !== null
      ? Number(product.product_qty)
      : product.quantity !== undefined && product.quantity !== null
      ? Number(product.quantity)
      : null;

  if (rawQty !== null && !Number.isNaN(rawQty)) {
    const nonFocInCartQty = Array.isArray(cartProducts)
      ? cartProducts.reduce((sum, item) => {
          const isFocItem = item?.is_gift && item?.type === "foc";
          if (isFocItem) return sum;
          if (String(item?.product_id) === String(product.product_id)) {
            return sum + Number(item?.quantity || item?.qty || 1);
          }
          return sum;
        }, 0)
      : 0;
    return rawQty - nonFocInCartQty <= 0;
  }

  return false;
};

const FreeGiftFeature = forwardRef(
  (
    {
      couponData,
      autoPopup = false,
      forcedOpen = false,
      onForcedClose,
      onProceedOrder,
      onEligibilityChange,
    },
    ref
  ) => {
    const {
      cartProducts,
      addProductToCart,
      setCartProducts,
      removeGiftFromCart,
      hasPreBookItem,
    } = useContextElement();
    const [thresholds, setThresholds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const [skippedThresholdId, setSkippedThresholdId] = useState(null);
    const [confirmedThresholdId, setConfirmedThresholdId] = useState(null);

    const hasAutoPoppedRef = useRef(false);
    const thresholdsRef = useRef([]);
    const dismissedGiftIdsRef = useRef(new Set());
    const lastThresholdIdRef = useRef(null);

    const locale = useLocale();
    const isArabic = locale === "ar";
    const { isLoggedIn } = useUser();

    useEffect(() => {
      setMounted(true);
    }, []);

    useEffect(() => {
      thresholdsRef.current = thresholds;
    }, [thresholds]);

    // Filter products that count towards the threshold.
    // Pre-book carts cannot mix regular FOC items in storeOrder, so exclude when pre-book is active.
    const getEligibleProducts = useCallback(
      (allowWithDiscount = false) => {
        if (hasPreBookItem) return [];
        return cartProducts.filter(
          (item) =>
            !item.is_gift &&
            item.collection_name?.trim()?.toLowerCase() !== "pre book" &&
            (allowWithDiscount || (!item.discount && !item.sale_price))
        );
      },
      [cartProducts, hasPreBookItem]
    );

    const currentUTC = new Date();
    const currentGST = new Date(currentUTC.getTime() + 4 * 60 * 60 * 1000);
    const current_date_time = currentGST
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");

    // Total price of eligible products
    const calculateEligibleTotalPrice = useCallback(
      (allowWithDiscount = false) => {
        const products = getEligibleProducts(allowWithDiscount);
        return products.reduce((acc, item) => {
          const actualPrice = item.sale_price || item.price;
          const codeKey = couponData?.code?.toLowerCase();
          if (
            codeKey &&
            item.coupon?.[codeKey]?.code === codeKey &&
            new Date(current_date_time) >=
              new Date(item.coupon?.[codeKey]?.start_date) &&
            new Date(current_date_time) <=
              new Date(item.coupon?.[codeKey]?.end_date)
          ) {
            return (
              acc +
              parseFloat(
                actualPrice -
                  (actualPrice / 100) * item.coupon[codeKey]?.value
              ) *
                item.quantity
            );
          } else if (
            isLoggedIn &&
            couponData &&
            couponData.type === "customer" &&
            (!couponData.start_date ||
              !couponData.end_date ||
              (new Date(current_date_time) >=
                new Date(couponData.start_date) &&
                new Date(current_date_time) <= new Date(couponData.end_date)))
          ) {
            const itemPrice =
              actualPrice - (actualPrice / 100) * couponData.value;
            return acc + parseFloat(itemPrice) * item.quantity;
          } else {
            return acc + parseFloat(actualPrice) * item.quantity;
          }
        }, 0);
      },
      [getEligibleProducts, couponData, current_date_time, isLoggedIn]
    );

    const findActiveThreshold = useCallback(
      (thresholdList) =>
        (thresholdList || []).find((threshold) => {
          const allowWithDiscount = Boolean(
            Number(threshold.allow_with_discount)
          );
          const total = calculateEligibleTotalPrice(allowWithDiscount);
          return (
            total >= parseFloat(threshold.min) &&
            (!threshold.max || total <= parseFloat(threshold.max))
          );
        }),
      [calculateEligibleTotalPrice]
    );

    const activeThreshold = findActiveThreshold(thresholds);

    // Always bypass stale ETag cache so mid-checkout stock depletion & customer Testing Gates are reflected immediately
    const fetchThresholds = useCallback(async (isInitial = false) => {
      try {
        const response = await authFetch("api/freeGiftProducts", {
          method: "GET",
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Failed to fetch thresholds");
        const data = await response.json();
        const nextThresholds = data.thresholds || [];
        thresholdsRef.current = nextThresholds;
        setThresholds(nextThresholds);
        return nextThresholds;
      } catch {
        return thresholdsRef.current;
      } finally {
        if (isInitial) setLoading(false);
      }
    }, []);

    // Initial fetch on mount & re-fetch whenever auth identity changes (login/logout/OTP verify)
    useEffect(() => {
      fetchThresholds(true);

      const handleAuthSync = () => {
        fetchThresholds(false);
      };

      if (typeof window !== "undefined") {
        window.addEventListener("auth-token-changed", handleAuthSync);
        window.addEventListener("user-logged-out", handleAuthSync);
      }

      return () => {
        if (typeof window !== "undefined") {
          window.removeEventListener("auth-token-changed", handleAuthSync);
          window.removeEventListener("user-logged-out", handleAuthSync);
        }
      };
    }, [fetchThresholds, isLoggedIn]);

    // Re-fetch silently when modal opens
    useEffect(() => {
      if (isModalOpen) {
        fetchThresholds(false);
      }
    }, [isModalOpen, fetchThresholds]);

    // Reset per-threshold user tracking when active threshold changes
    useEffect(() => {
      const nextId = activeThreshold?.id ?? null;
      if (lastThresholdIdRef.current !== nextId) {
        lastThresholdIdRef.current = nextId;
        hasAutoPoppedRef.current = false;
        dismissedGiftIdsRef.current = new Set();
        setSkippedThresholdId(null);
        setConfirmedThresholdId(null);
      }
    }, [activeThreshold?.id]);

    const anyThresholdAllowsDiscount = thresholds.some((t) =>
      Boolean(Number(t.allow_with_discount))
    );
    const hasEligibleCartProducts =
      getEligibleProducts(anyThresholdAllowsDiscount).length > 0;

    // Live pre-order verification invoked by Checkout right when "Place Order" is clicked
    const verifyBeforePlaceOrder = useCallback(async () => {
      const currentFocInCart = cartProducts.filter(
        (item) => item.is_gift && item.type === "foc"
      );
      const nonFocItems = cartProducts.filter(
        (item) => !(item.is_gift && item.type === "foc")
      );

      if (!hasEligibleCartProducts) {
        if (currentFocInCart.length > 0) {
          setCartProducts(nonFocItems);
          return { canProceed: true, cartMutated: true };
        }
        return { canProceed: true, cartMutated: false };
      }

      const freshThresholds = await fetchThresholds(false);
      const liveThreshold = findActiveThreshold(freshThresholds);

      if (!liveThreshold) {
        if (currentFocInCart.length > 0) {
          setCartProducts(nonFocItems);
          return { canProceed: true, cartMutated: true };
        }
        return { canProceed: true, cartMutated: false };
      }

      if (skippedThresholdId === liveThreshold.id) {
        if (currentFocInCart.length > 0) {
          setCartProducts(nonFocItems);
          return { canProceed: true, cartMutated: true };
        }
        return { canProceed: true, cartMutated: false };
      }

      const liveInStock = (liveThreshold.gifts || []).filter(
        (g) => !isProductOutOfStock(g, cartProducts)
      );
      const liveGiftLimit = Number(liveThreshold.gift_limit) || 1;
      const liveEffectiveLimit = Math.min(liveGiftLimit, liveInStock.length);

      // All FOC gifts are out of stock -> remove any stale FOC items and let order proceed
      if (liveInStock.length === 0 || liveEffectiveLimit === 0) {
        if (currentFocInCart.length > 0) {
          setCartProducts(nonFocItems);
          return { canProceed: true, cartMutated: true };
        }
        return { canProceed: true, cartMutated: false };
      }

      // Keep only FOC items in cart that are still valid & in stock
      const validFocInCart = currentFocInCart
        .filter((gift) =>
          liveInStock.some(
            (g) => String(g.product_id) === String(gift.product_id)
          )
        )
        .slice(0, liveEffectiveLimit);

      let cartNeedsUpdate = validFocInCart.length !== currentFocInCart.length;
      const nextFoc = [...validFocInCart];

      // Auto-add remaining in-stock gift(s) when inStock count <= gift_limit (e.g. 1 or 2 left for limit 2)
      if (liveInStock.length <= liveGiftLimit) {
        for (const gift of liveInStock) {
          if (nextFoc.length >= liveEffectiveLimit) break;
          const alreadyIn = nextFoc.some(
            (g) => String(g.product_id) === String(gift.product_id)
          );
          const dismissed = dismissedGiftIdsRef.current.has(
            String(gift.product_id)
          );
          if (!alreadyIn && !dismissed) {
            nextFoc.push({
              ...gift,
              product_qty: gift.product_qty ?? gift.quantity ?? null,
              quantity: 1,
              is_gift: true,
              campaign: gift.campaign,
              type: "foc",
            });
            cartNeedsUpdate = true;
          }
        }

        if (cartNeedsUpdate) {
          setCartProducts([...nonFocItems, ...nextFoc]);
        }
        return { canProceed: true, cartMutated: cartNeedsUpdate };
      }

      // More choices than giftLimit exist (e.g. 3+ in stock for limit 2)
      if (cartNeedsUpdate) {
        setCartProducts([...nonFocItems, ...nextFoc]);
      }

      if (
        nextFoc.length >= liveEffectiveLimit ||
        (confirmedThresholdId === liveThreshold.id && nextFoc.length > 0)
      ) {
        return { canProceed: true, cartMutated: cartNeedsUpdate };
      }

      return { canProceed: false, cartMutated: cartNeedsUpdate };
    }, [
      cartProducts,
      confirmedThresholdId,
      fetchThresholds,
      findActiveThreshold,
      hasEligibleCartProducts,
      setCartProducts,
      skippedThresholdId,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        verifyBeforePlaceOrder,
      }),
      [verifyBeforePlaceOrder]
    );

    // Auto-open modal on load ONLY when user actually needs to choose among > giftLimit options
    useEffect(() => {
      if (!autoPopup || loading || !activeThreshold || !hasEligibleCartProducts)
        return;
      if (skippedThresholdId === activeThreshold.id) return;

      const inStock =
        activeThreshold.gifts?.filter(
          (g) => !isProductOutOfStock(g, cartProducts)
        ) || [];
      const giftLimit = Number(activeThreshold.gift_limit) || 1;

      // Skip auto-popup when 0 gifts are in stock OR when inStock.length <= giftLimit (auto-added)
      if (inStock.length === 0 || inStock.length <= giftLimit) return;

      const effectiveLimit = Math.min(giftLimit, inStock.length);
      const giftsInCart = cartProducts.filter(
        (item) => item.is_gift && item.type === "foc"
      );

      if (giftsInCart.length < effectiveLimit && !hasAutoPoppedRef.current) {
        setIsModalOpen(true);
        hasAutoPoppedRef.current = true;
      }
    }, [
      activeThreshold,
      autoPopup,
      cartProducts,
      hasEligibleCartProducts,
      loading,
      skippedThresholdId,
    ]);

    const handleRemoveGift = (product) => {
      if (!product) return;
      dismissedGiftIdsRef.current.add(String(product.product_id));
      removeGiftFromCart(product.product_id, product.campaign);
    };

    // Handle gift selection with toggle and swap behavior
    const handleGiftSelect = (product) => {
      try {
        if (isProductOutOfStock(product, cartProducts)) {
          return;
        }
        const inStock =
          activeThreshold?.gifts?.filter(
            (g) => !isProductOutOfStock(g, cartProducts)
          ) || [];
        const effectiveLimit = Math.min(
          Number(activeThreshold?.gift_limit) || 1,
          inStock.length
        );
        if (effectiveLimit <= 0) return;

        const giftsInCart = cartProducts.filter(
          (item) => item.is_gift && item.type === "foc"
        );
        const isAlreadySelected = giftsInCart.some(
          (item) => String(item.product_id) === String(product.product_id)
        );

        if (isAlreadySelected) {
          handleRemoveGift(product);
        } else {
          dismissedGiftIdsRef.current.delete(String(product.product_id));
          if (skippedThresholdId === activeThreshold?.id) {
            setSkippedThresholdId(null);
          }

          if (giftsInCart.length >= effectiveLimit) {
            const nonFoc = cartProducts.filter(
              (item) => !(item.is_gift && item.type === "foc")
            );
            const keptGifts = giftsInCart.slice(1, effectiveLimit);
            setCartProducts([
              ...nonFoc,
              ...keptGifts,
              {
                ...product,
                product_qty: product.product_qty ?? product.quantity ?? null,
                quantity: 1,
                is_gift: true,
                campaign: product.campaign,
                type: "foc",
              },
            ]);
          } else {
            addProductToCart({
              ...product,
              product_qty: product.product_qty ?? product.quantity ?? null,
              quantity: 1,
              is_gift: true,
              campaign: product.campaign,
              type: "foc",
            });
          }
        }
      } catch {
        // ignore transient selection errors
      }
    };

    const handleConfirmSelection = () => {
      if (activeThreshold?.id) {
        setConfirmedThresholdId(activeThreshold.id);
        setSkippedThresholdId(null);
      }
      setIsModalOpen(false);
      if (forcedOpen) {
        if (onProceedOrder) {
          onProceedOrder();
        } else if (onForcedClose) {
          onForcedClose();
        }
      }
    };

    const handleContinueWithoutGifts = () => {
      if (activeThreshold?.id) {
        setSkippedThresholdId(activeThreshold.id);
        setConfirmedThresholdId(null);
      }
      const hasFocInCart = cartProducts.some(
        (item) => item.is_gift && item.type === "foc"
      );
      if (hasFocInCart) {
        setCartProducts((prev) =>
          prev.filter((item) => !(item.is_gift && item.type === "foc"))
        );
      }
      setIsModalOpen(false);
      if (forcedOpen) {
        if (onProceedOrder) {
          onProceedOrder();
        } else if (onForcedClose) {
          onForcedClose();
        }
      }
    };

    const handleDismissModal = () => {
      setIsModalOpen(false);
      if (forcedOpen && onForcedClose) {
        onForcedClose();
      }
    };

    // Synchronize cart FOC gifts with active threshold, live stock, and auto-add when inStock <= giftLimit
    useEffect(() => {
      if (loading) return;

      const currentFoc = cartProducts.filter(
        (item) => item.is_gift && item.type === "foc"
      );
      const nonFoc = cartProducts.filter(
        (item) => !(item.is_gift && item.type === "foc")
      );

      if (!hasEligibleCartProducts || thresholds.length === 0 || !activeThreshold) {
        if (currentFoc.length > 0 && (thresholds.length > 0 || !hasEligibleCartProducts)) {
          setCartProducts(nonFoc);
        }
        return;
      }

      if (skippedThresholdId === activeThreshold.id) {
        if (currentFoc.length > 0) {
          setCartProducts(nonFoc);
        }
        return;
      }

      const inStock =
        activeThreshold.gifts?.filter(
          (g) => !isProductOutOfStock(g, cartProducts)
        ) || [];
      const giftLimit = Number(activeThreshold.gift_limit) || 1;
      const effectiveLimit = Math.min(giftLimit, inStock.length);

      // Keep only valid, in-stock FOC gifts up to effectiveLimit
      const validFoc = currentFoc
        .filter((gift) =>
          inStock.some((g) => String(g.product_id) === String(gift.product_id))
        )
        .slice(0, effectiveLimit);

      let changed = validFoc.length !== currentFoc.length;
      const nextFoc = [...validFoc];

      // Auto-add whenever remaining in-stock gift count is > 0 and <= giftLimit (no choice required)
      if (inStock.length > 0 && inStock.length <= giftLimit) {
        for (const gift of inStock) {
          if (nextFoc.length >= effectiveLimit) break;
          const alreadyIn = nextFoc.some(
            (g) => String(g.product_id) === String(gift.product_id)
          );
          const dismissed = dismissedGiftIdsRef.current.has(
            String(gift.product_id)
          );
          if (!alreadyIn && !dismissed) {
            nextFoc.push({
              ...gift,
              product_qty: gift.product_qty ?? gift.quantity ?? null,
              quantity: 1,
              is_gift: true,
              campaign: gift.campaign,
              type: "foc",
            });
            changed = true;
          }
        }
      }

      if (changed) {
        setCartProducts([...nonFoc, ...nextFoc]);
      }
    }, [
      activeThreshold,
      cartProducts,
      hasEligibleCartProducts,
      loading,
      setCartProducts,
      skippedThresholdId,
      thresholds,
    ]);

    // If modal is open and all gifts become out of stock (or threshold disappears), auto-close & proceed if forced
    useEffect(() => {
      if (!isModalOpen || loading) return;
      const inStock =
        activeThreshold?.gifts?.filter(
          (g) => !isProductOutOfStock(g, cartProducts)
        ) || [];

      if (!activeThreshold || inStock.length === 0) {
        setIsModalOpen(false);
        if (forcedOpen) {
          if (onProceedOrder) {
            onProceedOrder();
          } else if (onForcedClose) {
            onForcedClose();
          }
        }
      }
    }, [
      activeThreshold,
      cartProducts,
      forcedOpen,
      isModalOpen,
      loading,
      onForcedClose,
      onProceedOrder,
    ]);

    // Report eligibility status to parent order gate
    useEffect(() => {
      if (!onEligibilityChange || loading) return;

      if (!hasEligibleCartProducts || !activeThreshold) {
        onEligibilityChange({ isEligible: false, giftsNeeded: 0 });
        return;
      }

      if (skippedThresholdId === activeThreshold.id) {
        onEligibilityChange({ isEligible: false, giftsNeeded: 0 });
        return;
      }

      const giftsInCartNow = cartProducts.filter(
        (item) => item.is_gift && item.type === "foc"
      );
      const giftLimitNow = Number(activeThreshold.gift_limit) || 1;
      const inStock =
        activeThreshold.gifts?.filter(
          (g) => !isProductOutOfStock(g, cartProducts)
        ) || [];

      // If 0 gifts in stock OR inStock.length <= giftLimit (auto-added), never block Place Order
      if (inStock.length === 0 || inStock.length <= giftLimitNow) {
        onEligibilityChange({ isEligible: false, giftsNeeded: 0 });
        return;
      }

      if (confirmedThresholdId === activeThreshold.id && giftsInCartNow.length > 0) {
        onEligibilityChange({ isEligible: false, giftsNeeded: 0 });
        return;
      }

      const effectiveLimit = Math.min(giftLimitNow, inStock.length);
      const giftsNeeded = Math.max(0, effectiveLimit - giftsInCartNow.length);
      onEligibilityChange({ isEligible: giftsNeeded > 0, giftsNeeded });
    }, [
      activeThreshold,
      cartProducts,
      confirmedThresholdId,
      hasEligibleCartProducts,
      loading,
      onEligibilityChange,
      skippedThresholdId,
    ]);

    // Sync forcedOpen -> open modal when there are actually in-stock choices to pick from
    useEffect(() => {
      if (!forcedOpen) return;
      const inStock =
        activeThreshold?.gifts?.filter(
          (g) => !isProductOutOfStock(g, cartProducts)
        ) || [];
      if (activeThreshold && inStock.length > 0) {
        setIsModalOpen(true);
      } else if (onProceedOrder) {
        onProceedOrder();
      } else if (onForcedClose) {
        onForcedClose();
      }
    }, [activeThreshold, cartProducts, forcedOpen, onForcedClose, onProceedOrder]);

    // Close modal on Escape key
    useEffect(() => {
      const handleKeyDown = (e) => {
        if (e.key === "Escape") {
          handleDismissModal();
        }
      };
      if (isModalOpen) {
        document.addEventListener("keydown", handleKeyDown);
        document.body.style.overflow = "hidden";
      } else {
        document.body.style.overflow = "";
      }
      return () => {
        document.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = "";
      };
    }, [isModalOpen, forcedOpen]);

    // Calculate next threshold info
    const nextThreshold = thresholds.find((threshold) => {
      const allowWithDiscount = Boolean(Number(threshold.allow_with_discount));
      const total = calculateEligibleTotalPrice(allowWithDiscount);
      return total < parseFloat(threshold.min);
    });

    const nextThresholdAllowDiscount = nextThreshold
      ? Boolean(Number(nextThreshold.allow_with_discount))
      : false;
    const currentTotalForNext = calculateEligibleTotalPrice(
      nextThresholdAllowDiscount
    );

    if (!hasEligibleCartProducts) return null;
    if (loading) return <></>;

    const giftsInCart = cartProducts.filter(
      (item) => item.is_gift && item.type === "foc"
    );
    const inStockGifts =
      activeThreshold?.gifts?.filter(
        (g) => !isProductOutOfStock(g, cartProducts)
      ) || [];
    const giftLimit = Number(activeThreshold?.gift_limit) || 1;
    const effectiveGiftLimit = Math.min(giftLimit, inStockGifts.length);
    const isSingleConfiguredGift =
      activeThreshold?.gifts?.length === 1 && giftLimit === 1;
    const isAutoFulfilledAllAvailable =
      inStockGifts.length > 0 &&
      inStockGifts.length <= giftLimit &&
      giftsInCart.length >= effectiveGiftLimit;

    // Progress towards next threshold
    const progressPercent = nextThreshold
      ? Math.min(100, (currentTotalForNext / nextThreshold.min) * 100)
      : 100;

    const amountNeeded = nextThreshold
      ? (nextThreshold.min - currentTotalForNext).toFixed(2)
      : 0;

    return (
      <>
        {/* ── LOCKED STATE ── */}
        {!activeThreshold && nextThreshold && (
          <div className="foc-strip foc-strip--locked">
            <div className="foc-locked-row">
              <div className="foc-gift-icon">🎁</div>
              <div className="foc-locked-text">
                <strong>
                  {isArabic
                    ? `أنفق ${amountNeeded} د.إ إضافية`
                    : `Spend AED ${amountNeeded} more`}
                </strong>{" "}
                {isArabic
                  ? "للحصول على هدية مجانية!"
                  : "to unlock a free gift!"}
              </div>
            </div>
            <div className="foc-progress-track">
              <div
                className="foc-progress-bar"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* ── UNLOCKED: SINGLE CONFIGURED GIFT ── */}
        {activeThreshold &&
          isSingleConfiguredGift &&
          (isProductOutOfStock(activeThreshold.gifts[0], cartProducts) ? (
            <div className="foc-strip foc-strip--locked foc-strip--oos">
              <div className="foc-locked-row">
                <div className="foc-gift-icon">🎁</div>
                <div className="foc-locked-text">
                  <strong>{activeThreshold.name}</strong> —{" "}
                  {he.decode(
                    (isArabic && activeThreshold.gifts[0]?.product_name_ar) ||
                      activeThreshold.gifts[0]?.product_name ||
                      ""
                  )}{" "}
                  {isArabic
                    ? "غير متوفر حالياً في المخزون"
                    : "is currently out of stock"}
                  .
                </div>
              </div>
            </div>
          ) : giftsInCart.length > 0 ? (
            <div className="foc-strip foc-strip--auto">
              <div className="foc-auto-icon">🎁</div>
              <div className="foc-auto-text">
                <p className="foc-auto-title">
                  {activeThreshold.name} —{" "}
                  {isArabic ? "تمت إضافة الهدية المجانية!" : "Free Gift Added!"}
                </p>
                <p className="foc-auto-sub">
                  {he.decode(
                    (isArabic && activeThreshold.gifts[0]?.product_name_ar) ||
                      activeThreshold.gifts[0]?.product_name ||
                      ""
                  )}{" "}
                  {isArabic
                    ? "تمت إضافتها إلى سلتك مجاناً."
                    : "has been added to your cart for free."}
                </p>
              </div>
              <span className="foc-auto-badge">
                {isArabic ? "مجاناً" : "FREE"}
              </span>
            </div>
          ) : null)}

        {/* ── UNLOCKED: MULTI-GIFT / CHOOSE GIFT STRIP ── */}
        {activeThreshold &&
          !isSingleConfiguredGift &&
          (inStockGifts.length === 0 ? (
            <div className="foc-strip foc-strip--locked foc-strip--oos">
              <div className="foc-locked-row">
                <div className="foc-gift-icon">🎁</div>
                <div className="foc-locked-text">
                  <strong>{activeThreshold.name}</strong> —{" "}
                  {isArabic
                    ? "هدايا العرض الترويجي غير متوفرة حالياً في المخزون."
                    : "Free gifts for this promotion are currently out of stock."}
                </div>
              </div>
            </div>
          ) : (
            <div className="foc-strip foc-strip--choose">
              <div className="foc-choose-header">
                <span className="foc-choose-header-icon">🎁</span>
                <p className="foc-choose-title">
                  {activeThreshold.name} —{" "}
                  {isAutoFulfilledAllAvailable
                    ? isArabic
                      ? effectiveGiftLimit > 1
                        ? "تمت إضافة الهدايا المجانية!"
                        : "تمت إضافة الهدية المجانية!"
                      : effectiveGiftLimit > 1
                      ? "Free Gifts Added!"
                      : "Free Gift Added!"
                    : isArabic
                    ? "لقد حصلت على هدايا مجانية!"
                    : "You've Earned Free Gifts!"}
                </p>
                <span className="foc-counter">
                  {giftsInCart.length}/{effectiveGiftLimit}
                </span>
              </div>

              {!isAutoFulfilledAllAvailable && (
                <button
                  type="button"
                  className="foc-choose-btn"
                  onClick={() => setIsModalOpen(true)}
                  aria-label="Choose your free gift"
                >
                  <div className="foc-choose-btn-shimmer" />
                  <span className="foc-choose-btn-left">
                    <span>
                      {isArabic
                        ? effectiveGiftLimit > 1
                          ? "اختر هداياك المجانية"
                          : "اختر هديتك المجانية"
                        : `Choose Your Free ${
                            effectiveGiftLimit > 1 ? "Gifts" : "Gift"
                          }`}
                    </span>
                    {giftsInCart.length > 0 && (
                      <span className="foc-selected-badge">
                        ✓ {giftsInCart.length} {isArabic ? "محدد" : "Selected"}
                      </span>
                    )}
                  </span>
                  <span className="foc-choose-btn-arrow">›</span>
                </button>
              )}

              {/* List selected products with clear Remove button */}
              {giftsInCart.length > 0 && (
                <div className="foc-selected-gifts-list">
                  {giftsInCart.map((gift, idx) => (
                    <div
                      key={gift.product_id || idx}
                      className="foc-selected-gift-row"
                    >
                      <div className="foc-selected-gift-left">
                        <span className="foc-selected-gift-icon">🎁</span>
                        <span className="foc-selected-gift-name">
                          {he.decode(
                            (isArabic && gift.product_name_ar) ||
                              gift.product_name ||
                              ""
                          )}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="foc-remove-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemoveGift(gift);
                        }}
                      >
                        {isArabic ? "إزالة" : "Remove"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

        {/* ── GIFT PICKER MODAL ── */}
        {isModalOpen &&
          activeThreshold &&
          inStockGifts.length > 0 &&
          mounted &&
          createPortal(
            <div
              className="foc-overlay"
              onClick={(e) => {
                if (e.target === e.currentTarget) handleDismissModal();
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Choose your free gift"
            >
              <div className="foc-modal">
                {/* Header */}
                <div className="foc-modal-header">
                  <div className="foc-modal-header-text">
                    <p className="foc-modal-title">
                      🎁{" "}
                      {isArabic
                        ? effectiveGiftLimit > 1
                          ? "اختر هداياك المجانية"
                          : "اختر هديتك المجانية"
                        : `Choose Your Free ${
                            effectiveGiftLimit > 1 ? "Gifts" : "Gift"
                          }`}
                      <span className="foc-modal-subtitle">
                        {isArabic
                          ? `اختر حتى ${effectiveGiftLimit} · ${giftsInCart.length}/${effectiveGiftLimit} محدد`
                          : `Select up to ${effectiveGiftLimit} ${
                              effectiveGiftLimit > 1 ? "perfumes" : "perfume"
                            } · ${giftsInCart.length}/${effectiveGiftLimit} selected`}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="foc-modal-close"
                    onClick={handleDismissModal}
                    aria-label="Close gift picker"
                  >
                    ✕
                  </button>
                </div>

                {/* Body – Gift Grid */}
                <div className="foc-modal-body">
                  <div className="foc-gifts-grid">
                    {inStockGifts.map((product, i) => {
                      const isSelected = giftsInCart.some(
                        (item) =>
                          String(item.product_id) === String(product.product_id)
                      );
                      const isMaxedOut =
                        giftsInCart.length >= effectiveGiftLimit;
                      const isSelectionDisabled = isMaxedOut && !isSelected;
                      const displayName =
                        (isArabic && product.product_name_ar) ||
                        product.product_name ||
                        "";

                      return (
                        <div
                          key={product.product_id || i}
                          className={`foc-gift-card ${
                            isSelected ? "foc-gift-card--selected" : ""
                          } ${
                            isSelectionDisabled
                              ? "foc-gift-card--disabled"
                              : ""
                          }`}
                          onClick={() => {
                            if (!isSelectionDisabled) {
                              handleGiftSelect(product);
                            }
                          }}
                        >
                          {/* Image */}
                          <div className="foc-gift-card-img">
                            <Image
                              src={`${process.env.NEXT_PUBLIC_API_URL}storage/${product.image}`}
                              alt={he.decode(displayName)}
                              fill
                              sizes="(max-width: 480px) 45vw, 30vw"
                              className="pc__img"
                              loading="lazy"
                              style={{ objectFit: "cover" }}
                            />
                            <span className="foc-free-badge">
                              {isArabic ? "مجاناً" : "FREE"}
                            </span>
                            {isSelected && (
                              <div className="foc-selected-check">
                                <div className="foc-selected-check-icon">✓</div>
                              </div>
                            )}
                          </div>

                          {/* Info */}
                          <div className="foc-gift-card-info">
                            <p className="foc-gift-card-name">
                              {he.decode(displayName)}
                            </p>
                            <button
                              type="button"
                              className={`foc-gift-select-btn ${
                                isSelected
                                  ? "foc-gift-select-btn--selected"
                                  : ""
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isSelectionDisabled) {
                                  handleGiftSelect(product);
                                }
                              }}
                              disabled={isSelectionDisabled}
                              aria-label={
                                isSelected
                                  ? `${
                                      isArabic ? "إزالة" : "Remove"
                                    } ${he.decode(displayName)}`
                                  : `${
                                      isArabic ? "اختيار" : "Select"
                                    } ${he.decode(displayName)}`
                              }
                            >
                              {isSelected
                                ? isArabic
                                  ? "إزالة"
                                  : "Remove"
                                : isArabic
                                ? "اختيار"
                                : "Select"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Footer */}
                <div className="foc-modal-footer">
                  {forcedOpen &&
                    effectiveGiftLimit > 0 &&
                    giftsInCart.length < effectiveGiftLimit && (
                      <p
                        className="foc-footer-hint"
                        style={{
                          color: "#b45309",
                          fontWeight: "600",
                          marginTop: 0,
                          marginBottom: "10px",
                        }}
                      >
                        {isArabic
                          ? `يمكنك اختيار ${
                              effectiveGiftLimit - giftsInCart.length
                            } هدية مجانية إضافية أو المتابعة بدون هدايا.`
                          : `You can select ${
                              effectiveGiftLimit - giftsInCart.length
                            } more free ${
                              effectiveGiftLimit - giftsInCart.length === 1
                                ? "gift"
                                : "gifts"
                            }, or continue without free gifts.`}
                      </p>
                    )}

                  <button
                    type="button"
                    className="foc-confirm-btn"
                    onClick={handleConfirmSelection}
                    disabled={effectiveGiftLimit > 0 && giftsInCart.length === 0}
                    aria-label="Confirm gift selection"
                  >
                    <span>
                      {forcedOpen
                        ? isArabic
                          ? "تأكيد ومتابعة الطلب"
                          : "Confirm & Continue"
                        : isArabic
                        ? "تأكيد الاختيار"
                        : "Confirm Selection"}
                    </span>
                    {giftsInCart.length > 0 && (
                      <span className="foc-confirm-icon">✓</span>
                    )}
                  </button>

                  <button
                    type="button"
                    className="foc-skip-btn"
                    onClick={handleContinueWithoutGifts}
                  >
                    {forcedOpen
                      ? isArabic
                        ? "المتابعة بدون هدايا مجانية وإتمام الطلب"
                        : "Continue without free gifts & proceed"
                      : isArabic
                      ? "المتابعة بدون هدايا مجانية"
                      : "Continue without free gifts"}
                  </button>

                  {!forcedOpen &&
                    effectiveGiftLimit > 0 &&
                    giftsInCart.length < effectiveGiftLimit && (
                      <p className="foc-footer-hint">
                        {effectiveGiftLimit - giftsInCart.length}{" "}
                        {isArabic
                          ? "متبقي للاختيار"
                          : `${
                              effectiveGiftLimit - giftsInCart.length === 1
                                ? "gift"
                                : "gifts"
                            } remaining to select`}
                      </p>
                    )}
                </div>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }
);

FreeGiftFeature.displayName = "FreeGiftFeature";

export default FreeGiftFeature;
