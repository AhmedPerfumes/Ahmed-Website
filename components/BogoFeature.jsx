"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { Navigation, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { useContextElement } from "@/context/Context";
import { useMenu } from "@/context/MenuContext";
import { useUser } from "@/context/UserContext";
import {
  clearBogoCampaignCache,
  doesItemQualifyForBogoBuy,
  getAvailableBogoGiftStock,
  isBogoCampaignSkipped,
  isPreBookItem,
  loadBogoCampaigns,
  markBogoCampaignSkipped,
} from "@/utils/bogo";
import BogoGiftPickerModal from "@/components/common/BogoGiftPickerModal";
import { useLocale } from "next-intl";
import he from "he";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

const getCurrentGSTDateTime = () => {
  const currentUTC = new Date();
  const currentGST = new Date(currentUTC.getTime() + 4 * 60 * 60 * 1000);
  return currentGST.toISOString().slice(0, 19).replace("T", " ");
};

const isDiscountActive = (discount, currentDateTimeStr) => {
  if (!discount) return false;
  const now = new Date(currentDateTimeStr);
  if (discount.start_date && now < new Date(discount.start_date)) return false;
  if (discount.end_date && now > new Date(discount.end_date)) return false;
  if (discount.discount_type === "percent") {
    return Number(discount.value || 0) > 0;
  }
  if (discount.discount_type === "amount") {
    return discount.final_price != null && Number(discount.final_price) >= 0;
  }
  return false;
};

const getUnitSaleSavings = (item, currentDateTimeStr) => {
  if (!item || item.is_gift || item.is_gift_card) return 0;
  const rawDiscount = item._original_discount || item.discount;
  if (!isDiscountActive(rawDiscount, currentDateTimeStr)) return 0;

  const basePrice = Number(item.price || 0);
  if (basePrice <= 0) return 0;

  let discounted = basePrice;
  if (rawDiscount.discount_type === "percent") {
    discounted = basePrice - (basePrice * Number(rawDiscount.value || 0)) / 100;
  } else if (rawDiscount.discount_type === "amount") {
    discounted = Number(rawDiscount.final_price || 0);
  }
  const unitSalePrice = Number(discounted.toFixed(2));
  return Number(Math.max(0, basePrice - unitSalePrice).toFixed(2));
};

const getItemSaleSavings = (item, currentDateTimeStr) => {
  const qty = Number(item?.quantity || 0);
  if (qty <= 0) return 0;
  return Number((getUnitSaleSavings(item, currentDateTimeStr) * qty).toFixed(2));
};

const buildGiftThumbUrl = (img) => {
  if (!img) return "/assets/images/ahmed-favicon.png";
  if (/^https?:\/\//i.test(img)) return img;
  const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");
  return `${base}storage/${String(img).replace(/^\/+/, "")}`;
};

/**
 * Unified 2-mode BOGO evaluator:
 *  - Mode A (`promo.isGiftPoolMode === true`):
 *    Explicit `Free Products` exist (e.g. Online Exclusives). Every `buy_quantity` qualifying
 *    paid items unlocks `get_quantity` separate free gift picks (`{ is_gift: true, type: 'bogo' }`).
 *    Uses smart trigger-line pairing (0-discount items consumed first) so unrelated discounted
 *    items in the cart keep their active Sale discounts undisturbed!
 *  - Mode B (`promo.isGiftPoolMode === false`):
 *    Legacy In-Cart Deduction (`bogo_free_qty` applied to lowest-priced item already in cart).
 */
const evaluateCampaign = (
  promo,
  cart,
  selectedGiftsForCampaign,
  userChoice,
  currentDateTimeStr
) => {
  const {
    buy_quantity,
    get_quantity,
    selection_rule,
    buy_products,
    free_products,
    explicitFreeProducts,
    isGiftPoolMode,
    campaign,
  } = promo;

  if (Array.isArray(cart) && cart.some(isPreBookItem)) {
    return {
      qualifies: false,
      isGiftPoolMode: Boolean(isGiftPoolMode),
      qualifyingIndices: [],
      triggerIndices: [],
      qualifyingProducts: [],
      candidateProducts: [],
      giftsAllowed: 0,
      selectedPoolGifts: [],
      selectedPoolGiftQty: 0,
      inBagConvertibleCandidate: null,
      needsSelection: false,
      hasOverlappingSale: false,
      saleSavings: 0,
      bogoSavings: 0,
      recommendedOffer: "bogo",
      activeOffer: "bogo",
      desiredFree: [],
    };
  }

  const qualifyingIndices = [];
  cart.forEach((item, idx) => {
    if (doesItemQualifyForBogoBuy(promo, item)) {
      qualifyingIndices.push(idx);
    }
  });

  const qualifyingProducts = qualifyingIndices.map((idx) => cart[idx]);
  const totalQuantity = qualifyingProducts.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0
  );
  const giftSets = Math.floor(totalQuantity / buy_quantity);
  const giftsAllowed = giftSets * get_quantity;

  // ═══════════════════════════════════════════════════════════════════
  // MODE A: GIFT-POOL PICKER MODE (Explicit Free Products e.g. Online Exclusives)
  // ═══════════════════════════════════════════════════════════════════
  if (isGiftPoolMode) {
    const selectedPoolGifts = cart.filter(
      (item) =>
        item?.is_gift && item?.type === "bogo" && item?.campaign === campaign
    );
    const selectedPoolGiftQty = selectedPoolGifts.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0),
      0
    );

    const poolList = Array.isArray(explicitFreeProducts)
      ? explicitFreeProducts
      : Array.isArray(free_products)
      ? free_products
      : [];

    if (giftsAllowed <= 0 || poolList.length === 0) {
      return {
        qualifies: false,
        isGiftPoolMode: true,
        qualifyingIndices,
        triggerIndices: [],
        qualifyingProducts,
        candidateProducts: poolList,
        giftsAllowed: 0,
        selectedPoolGifts,
        selectedPoolGiftQty,
        inBagConvertibleCandidate: null,
        needsSelection: false,
        hasOverlappingSale: false,
        saleSavings: 0,
        bogoSavings: 0,
        recommendedOffer: "bogo",
        activeOffer: "bogo",
        desiredFree: [],
      };
    }

    // Smart Trigger Pairing: consume non-discounted cart lines FIRST so extra discounted items
    // beyond `giftSets * buy_quantity` keep their running Sale discounts!
    const requiredTriggerUnits = giftSets * buy_quantity;
    const sortedTriggerCandidates = qualifyingIndices
      .map((idx) => ({
        idx,
        qty: Number(cart[idx].quantity) || 0,
        unitSaleSavings: getUnitSaleSavings(cart[idx], currentDateTimeStr),
        lineSaleSavings: getItemSaleSavings(cart[idx], currentDateTimeStr),
      }))
      .sort((a, b) => {
        if (a.unitSaleSavings !== b.unitSaleSavings) {
          return a.unitSaleSavings - b.unitSaleSavings;
        }
        return a.lineSaleSavings - b.lineSaleSavings;
      });

    const triggerIndices = [];
    let accumulatedUnits = 0;
    for (const cand of sortedTriggerCandidates) {
      if (accumulatedUnits >= requiredTriggerUnits) break;
      triggerIndices.push(cand.idx);
      accumulatedUnits += cand.qty;
    }

    const triggerSaleSavings = Number(
      triggerIndices
        .reduce((sum, idx) => sum + getItemSaleSavings(cart[idx], currentDateTimeStr), 0)
        .toFixed(2)
    );

    // Compute BOGO gift value: actual selected gifts + potential value of remaining unpicked gift slots
    const maxInStockGiftPrice = poolList.reduce((maxP, fp) => {
      const avail = getAvailableBogoGiftStock(fp, cart, campaign);
      const origP = Number(fp.original_price ?? fp.price ?? 0);
      return avail > 0 && origP > maxP ? origP : maxP;
    }, 0);
    const fallbackMaxGiftPrice =
      maxInStockGiftPrice > 0
        ? maxInStockGiftPrice
        : poolList.reduce(
            (maxP, fp) => Math.max(maxP, Number(fp.original_price ?? fp.price ?? 0)),
            0
          );

    const pickedValue = selectedPoolGifts.reduce(
      (sum, g) =>
        sum +
        Number(g.original_price ?? g.price ?? 0) * (Number(g.quantity) || 0),
      0
    );
    const unpickedSlots = Math.max(0, giftsAllowed - selectedPoolGiftQty);
    const bogoSavings = Number(
      (pickedValue + unpickedSlots * fallbackMaxGiftPrice).toFixed(2)
    );

    const hasOverlappingSale = triggerSaleSavings > 0 && bogoSavings > 0;
    const recommendedOffer = bogoSavings >= triggerSaleSavings ? "bogo" : "sale";
    const activeOffer = hasOverlappingSale
      ? userChoice || recommendedOffer
      : "bogo";

    // Check if shopper manually placed an eligible Online Exclusive as a paid item in their bag
    // while still having >= requiredTriggerUnits without 1 unit of it
    let inBagConvertibleCandidate = null;
    if (selectedPoolGiftQty < giftsAllowed) {
      for (let i = 0; i < cart.length; i++) {
        const item = cart[i];
        if (!item || item.is_gift || item.is_gift_card) continue;
        const pid = String(item.product_id);
        if (!promo.freeProductIdSet?.has(pid)) continue;

        const qualifiesAsBuy = doesItemQualifyForBogoBuy(promo, item);
        const remainingPaidIfConverted = qualifiesAsBuy
          ? totalQuantity - 1
          : totalQuantity;

        if (remainingPaidIfConverted >= buy_quantity) {
          const matchingPoolProduct = poolList.find(
            (fp) => String(fp.product_id) === pid
          );
          if (matchingPoolProduct) {
            inBagConvertibleCandidate = {
              cartIndex: i,
              cartItem: item,
              poolProduct: matchingPoolProduct,
            };
            break;
          }
        }
      }
    }

    return {
      qualifies: true,
      isGiftPoolMode: true,
      qualifyingIndices,
      triggerIndices,
      qualifyingProducts,
      candidateProducts: poolList,
      giftsAllowed,
      selectedPoolGifts,
      selectedPoolGiftQty,
      inBagConvertibleCandidate,
      needsSelection: true,
      hasOverlappingSale,
      saleSavings: triggerSaleSavings,
      bogoSavings,
      recommendedOffer,
      activeOffer,
      desiredFree: [],
    };
  }

  // ═══════════════════════════════════════════════════════════════════
  // MODE B: LEGACY IN-CART DEDUCTION MODE (`bogo_free_qty`)
  // ═══════════════════════════════════════════════════════════════════
  const candidateIndices = qualifyingIndices.filter((idx) =>
    free_products.some(
      (fp) => String(fp.product_id) === String(cart[idx].product_id)
    )
  );
  const candidateProducts = candidateIndices.map((idx) => cart[idx]);

  if (giftsAllowed <= 0 || candidateProducts.length === 0) {
    return {
      qualifies: false,
      isGiftPoolMode: false,
      qualifyingIndices,
      triggerIndices: [],
      qualifyingProducts,
      candidateProducts,
      giftsAllowed: 0,
      selectedPoolGifts: [],
      selectedPoolGiftQty: 0,
      inBagConvertibleCandidate: null,
      needsSelection: false,
      hasOverlappingSale: false,
      saleSavings: 0,
      bogoSavings: 0,
      recommendedOffer: "bogo",
      activeOffer: "bogo",
      desiredFree: [],
    };
  }

  const prices = candidateProducts.map((p) => Number(p.price) || 0);
  const hasDifferentPrices = new Set(prices).size > 1;
  const needsSelection =
    selection_rule === "customer_select" &&
    hasDifferentPrices &&
    giftsAllowed > 0;

  const sortedCandidates = [...candidateIndices]
    .map((idx) => ({
      idx,
      product_id: cart[idx].product_id,
      price: Number(cart[idx].price) || 0,
      qty: Number(cart[idx].quantity) || 0,
    }))
    .sort((a, b) => a.price - b.price);

  const autoCheapestFree = [];
  let remAuto = giftsAllowed;
  for (const candidate of sortedCandidates) {
    if (remAuto <= 0) break;
    const freeQty = Math.min(candidate.qty, remAuto);
    if (freeQty > 0) {
      autoCheapestFree.push({
        product_id: candidate.product_id,
        free_qty: freeQty,
        price: candidate.price,
      });
      remAuto -= freeQty;
    }
  }

  const selectedFree = [];
  const selected = selectedGiftsForCampaign || [];
  if (selected.length > 0) {
    let remSel = giftsAllowed;
    for (const sel of selected) {
      if (remSel <= 0) break;
      const product = qualifyingProducts.find(
        (p) => String(p.product_id) === String(sel.product_id)
      );
      if (product) {
        const freeQty = Math.min(
          sel.quantity || get_quantity,
          Number(product.quantity) || 0,
          remSel
        );
        if (freeQty > 0) {
          selectedFree.push({
            product_id: product.product_id,
            free_qty: freeQty,
            price: Number(product.price) || 0,
          });
          remSel -= freeQty;
        }
      }
    }
  }

  let rawBogoSavings = 0;
  if (!needsSelection) {
    rawBogoSavings = autoCheapestFree.reduce(
      (sum, d) => sum + d.free_qty * d.price,
      0
    );
  } else if (selectedFree.length > 0) {
    rawBogoSavings = selectedFree.reduce(
      (sum, d) => sum + d.free_qty * d.price,
      0
    );
    const selectedTotalQty = selectedFree.reduce(
      (sum, d) => sum + d.free_qty,
      0
    );
    let unpicked = Math.max(0, giftsAllowed - selectedTotalQty);
    if (unpicked > 0) {
      for (const cand of sortedCandidates) {
        if (unpicked <= 0) break;
        const alreadyUsed =
          selectedFree.find(
            (s) => String(s.product_id) === String(cand.product_id)
          )?.free_qty || 0;
        const avail = Math.max(0, cand.qty - alreadyUsed);
        const take = Math.min(avail, unpicked);
        if (take > 0) {
          rawBogoSavings += take * cand.price;
          unpicked -= take;
        }
      }
    }
  } else {
    rawBogoSavings = autoCheapestFree.reduce(
      (sum, d) => sum + d.free_qty * d.price,
      0
    );
  }

  const bogoSavings = Number(rawBogoSavings.toFixed(2));
  const saleSavings = Number(
    qualifyingProducts
      .reduce((sum, item) => sum + getItemSaleSavings(item, currentDateTimeStr), 0)
      .toFixed(2)
  );

  const hasOverlappingSale = saleSavings > 0 && bogoSavings > 0;
  const recommendedOffer = bogoSavings >= saleSavings ? "bogo" : "sale";
  const activeOffer = hasOverlappingSale
    ? userChoice || recommendedOffer
    : "bogo";
  const desiredFree =
    activeOffer === "bogo"
      ? needsSelection
        ? selectedFree
        : autoCheapestFree
      : [];

  return {
    qualifies: true,
    isGiftPoolMode: false,
    qualifyingIndices,
    triggerIndices: qualifyingIndices,
    qualifyingProducts,
    candidateProducts,
    giftsAllowed,
    selectedPoolGifts: [],
    selectedPoolGiftQty: 0,
    inBagConvertibleCandidate: null,
    needsSelection,
    hasOverlappingSale,
    saleSavings,
    bogoSavings,
    recommendedOffer,
    activeOffer,
    desiredFree,
  };
};

const swiperOptions = {
  autoplay: false,
  slidesPerView: 6,
  slidesPerGroup: 4,
  effect: "none",
  modules: [Pagination, Navigation],
  pagination: {
    el: ".products-pagination",
    type: "bullets",
    clickable: true,
  },
  navigation: {
    nextEl: ".ssn11",
    prevEl: ".ssp11",
  },
  breakpoints: {
    320: {
      slidesPerView: 2,
      slidesPerGroup: 2,
    },
    768: {
      slidesPerView: 3,
      slidesPerGroup: 3,
    },
    992: {
      slidesPerView: 4,
      slidesPerGroup: 4,
    },
  },
};

const BOGOFeature = forwardRef(
  ({ onOverlappingCampaignsChange, onProceedOrder }, ref) => {
    const { cartProducts, setCartProducts, setPromotionsContext } =
      useContextElement();
    const { currency } = useMenu();
    const userCtx = useUser();
    const userId = userCtx?.user?.id ?? null;
    const isLoggedIn = Boolean(userCtx?.isLoggedIn);
    const authLoading = Boolean(userCtx?.authLoading);
    const locale = useLocale();
    const isArabic = locale === "ar";
    const currencySymbol = currency?.symbol || "AED";

    const [selectedGifts, setSelectedGifts] = useState({});
    const [offerChoices, setOfferChoices] = useState({});
    const [promotions, setPromotions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalState, setModalState] = useState({
      campaignSlug: null,
      forcedOpen: false,
    });

    const latestCartRef = useRef(cartProducts);
    const prevOverlapKeyRef = useRef("");
    // Stash user's chosen BOGO gifts if they temporarily toggle 'Sale Discount' radio card
    const stashedGiftsByCampaignRef = useRef({});

    useEffect(() => {
      latestCartRef.current = cartProducts;
    }, [cartProducts]);

    // Cleanup on unmount: restore temporary Checkout BOGO flags (`bogo_free_qty`, `_original_discount`)
    // and remove checkout-only FOC gifts, while PRESERVING customer-selected `type === "bogo"` gifts!
    useEffect(() => {
      return () => {
        const currentCart = latestCartRef.current;
        if (!currentCart?.length) return;

        const needsCleanup = currentCart.some(
          (item) =>
            item.bogo_free_qty ||
            item._original_discount ||
            item.bogo_campaign ||
            (item.is_gift && item.type !== "bogo")
        );
        if (!needsCleanup) return;

        const cleanedCart = currentCart
          .filter((item) => !(item.is_gift && item.type !== "bogo"))
          .map((item) => {
            if (
              item.bogo_free_qty ||
              item._original_discount ||
              item.bogo_campaign
            ) {
              const {
                bogo_free_qty,
                bogo_campaign,
                _original_discount,
                ...rest
              } = item;
              return {
                ...rest,
                discount:
                  _original_discount !== undefined
                    ? _original_discount
                    : rest.discount,
              };
            }
            return item;
          });

        setCartProducts(cleanedCart);
      };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Fetch BOGO promotion rules (auth-aware via apiClient for Testing Gate)
    useEffect(() => {
      let active = true;

      const fetchBogoRules = async (forceRefresh = true) => {
        try {
          const rawList = await loadBogoCampaigns({ forceRefresh });
          if (!active) return;
          const validPromotions = (rawList || []).filter(
            (promo) => promo.campaign && promo.buy_products
          );
          setPromotions(validPromotions);
          setPromotionsContext(validPromotions);
        } catch {
          if (!active) return;
          setPromotions([]);
          setPromotionsContext([]);
        } finally {
          if (active) setLoading(false);
        }
      };

      fetchBogoRules(true);

      const handleAuthChange = () => fetchBogoRules(true);
      const handleLogout = () => {
        clearBogoCampaignCache();
        fetchBogoRules(true);
      };

      if (typeof window !== "undefined") {
        window.addEventListener("auth-token-changed", handleAuthChange);
        window.addEventListener("user-logged-out", handleLogout);
      }

      return () => {
        active = false;
        if (typeof window !== "undefined") {
          window.removeEventListener("auth-token-changed", handleAuthChange);
          window.removeEventListener("user-logged-out", handleLogout);
        }
      };
    }, [setPromotionsContext, userId, isLoggedIn, authLoading]);

    // Pre-submit verification exposed to Checkout's handleFormSubmit
    useImperativeHandle(
      ref,
      () => ({
        verifyBeforePlaceOrder: async () => {
          const currentCart = latestCartRef.current || [];
          if (!currentCart.length || currentCart.some(isPreBookItem)) {
            return { canProceed: true, cartMutated: false };
          }

          let freshPromotions = promotions;
          try {
            const loaded = await loadBogoCampaigns({ forceRefresh: true });
            if (Array.isArray(loaded)) {
              freshPromotions = loaded;
              setPromotions(loaded);
              setPromotionsContext(loaded);
            }
          } catch {
            // Proceed with current state if transient error
          }

          const nowStr = getCurrentGSTDateTime();
          let nextCart = currentCart.map((item) => ({ ...item }));
          let cartMutated = false;

          for (const promo of freshPromotions) {
            if (!promo?.campaign || !promo.isGiftPoolMode) continue;

            const evalResult = evaluateCampaign(
              promo,
              nextCart,
              selectedGifts[promo.campaign],
              offerChoices[promo.campaign],
              nowStr
            );

            // If user selected Sale offer or no longer qualifies, strip any stray BOGO gifts for this campaign
            if (!evalResult.qualifies || evalResult.activeOffer === "sale") {
              const beforeLen = nextCart.length;
              nextCart = nextCart.filter(
                (item) =>
                  !(
                    item?.is_gift &&
                    item?.type === "bogo" &&
                    item?.campaign === promo.campaign
                  )
              );
              if (nextCart.length !== beforeLen) {
                cartMutated = true;
              }
              continue;
            }

            // Validate live stock of selected BOGO gifts
            let oosDetected = false;
            const poolList = promo.explicitFreeProducts || [];
            let remainingAllowed = evalResult.giftsAllowed;

            nextCart = nextCart.reduce((acc, item) => {
              if (
                !item?.is_gift ||
                item?.type !== "bogo" ||
                item?.campaign !== promo.campaign
              ) {
                acc.push(item);
                return acc;
              }

              const freshGift = poolList.find(
                (fp) => String(fp.product_id) === String(item.product_id)
              );
              if (!freshGift) {
                oosDetected = true;
                cartMutated = true;
                return acc;
              }

              const avail = getAvailableBogoGiftStock(
                freshGift,
                nextCart,
                promo.campaign
              );
              const wanted = Math.max(0, Number(item.quantity) || 0);
              const clamped = Math.min(wanted, avail, remainingAllowed);

              if (clamped < wanted) {
                oosDetected = true;
                cartMutated = true;
              }

              if (clamped > 0) {
                remainingAllowed -= clamped;
                acc.push({ ...item, quantity: clamped });
              }
              return acc;
            }, []);

            if (oosDetected) {
              setCartProducts(nextCart);
              markBogoCampaignSkipped(promo.campaign, false);
              setModalState({
                campaignSlug: promo.campaign,
                forcedOpen: true,
              });
              return { canProceed: false, cartMutated: true, reason: "oos" };
            }

            // Check if customer unlocked a free gift and hasn't picked it (and hasn't explicitly skipped)
            const currentPickedQty = nextCart.reduce(
              (sum, item) =>
                item?.is_gift &&
                item?.type === "bogo" &&
                item?.campaign === promo.campaign
                  ? sum + (Number(item.quantity) || 0)
                  : sum,
              0
            );

            if (
              currentPickedQty < evalResult.giftsAllowed &&
              !isBogoCampaignSkipped(promo.campaign)
            ) {
              const hasAnyInStockOption = poolList.some(
                (fp) =>
                  getAvailableBogoGiftStock(fp, nextCart, promo.campaign) > 0
              );
              if (hasAnyInStockOption) {
                setModalState({
                  campaignSlug: promo.campaign,
                  forcedOpen: true,
                });
                return {
                  canProceed: false,
                  cartMutated,
                  reason: "unpicked",
                };
              }
            }
          }

          if (cartMutated) {
            setCartProducts(nextCart);
          }

          return { canProceed: true, cartMutated };
        },
      }),
      [promotions, selectedGifts, offerChoices, setCartProducts, setPromotionsContext]
    );

    // Report all unlocked campaigns rendered by BogoFeature so Checkout hides duplicate BogoProgress cards
    const renderedUnlockedCampaignIds = useMemo(() => {
      if (loading || !promotions.length || !cartProducts?.length) return [];
      const nowStr = getCurrentGSTDateTime();
      return promotions
        .filter((promo) => {
          if (!promo.campaign) return false;
          const evalResult = evaluateCampaign(
            promo,
            cartProducts,
            selectedGifts[promo.campaign],
            offerChoices[promo.campaign],
            nowStr
          );
          return evalResult.qualifies && evalResult.giftsAllowed > 0;
        })
        .map((promo) => promo.campaign);
    }, [promotions, cartProducts, selectedGifts, offerChoices, loading]);

    useEffect(() => {
      if (!onOverlappingCampaignsChange) return;
      const key = renderedUnlockedCampaignIds.join(",");
      if (prevOverlapKeyRef.current !== key) {
        prevOverlapKeyRef.current = key;
        onOverlappingCampaignsChange(renderedUnlockedCampaignIds);
      }
    }, [renderedUnlockedCampaignIds, onOverlappingCampaignsChange]);

    // ═══════════════════════════════════════════════════════════════════
    // MAIN BOGO CART SYNCHRONIZATION (Both Gift-Pool & In-Cart Deduction)
    // ═══════════════════════════════════════════════════════════════════
    useEffect(() => {
      if (loading) return;

      const timer = setTimeout(() => {
        let updatedCart = cartProducts.map((item) => ({ ...item }));
        let cartChanged = false;
        const nowStr = getCurrentGSTDateTime();
        const activeCampaignSet = new Set(
          promotions.map((p) => p.campaign).filter(Boolean)
        );

        // 1) Clean up flags or gift rows belonging to inactive/gated campaigns
        updatedCart = updatedCart.filter((item) => {
          if (
            item?.is_gift &&
            item?.type === "bogo" &&
            !activeCampaignSet.has(item.campaign)
          ) {
            cartChanged = true;
            return false;
          }
          return true;
        });

        updatedCart.forEach((item, idx) => {
          if (item.bogo_campaign && !activeCampaignSet.has(item.bogo_campaign)) {
            const {
              bogo_free_qty,
              bogo_campaign,
              _original_discount,
              ...rest
            } = item;
            updatedCart[idx] = {
              ...rest,
              discount:
                _original_discount !== undefined
                  ? _original_discount
                  : rest.discount,
            };
            cartChanged = true;
          }
        });

        promotions.forEach((promo) => {
          const { campaign, isGiftPoolMode } = promo;
          if (!campaign) return;

          const evalResult = evaluateCampaign(
            promo,
            updatedCart,
            selectedGifts[campaign],
            offerChoices[campaign],
            nowStr
          );

          const {
            qualifies,
            qualifyingIndices,
            triggerIndices,
            activeOffer,
            desiredFree,
            selectedPoolGiftQty,
          } = evalResult;

          // ─── MODE A: GIFT-POOL PICKER MODE ─────────────────────────
          if (isGiftPoolMode) {
            if (!qualifies || activeOffer === "sale") {
              // Stash & remove any BOGO gift rows for this campaign when user switches to Sale Discount
              const existingGifts = updatedCart.filter(
                (item) =>
                  item?.is_gift &&
                  item?.type === "bogo" &&
                  item?.campaign === campaign
              );
              if (existingGifts.length > 0) {
                if (activeOffer === "sale" && qualifies) {
                  stashedGiftsByCampaignRef.current[campaign] = existingGifts;
                }
                updatedCart = updatedCart.filter(
                  (item) =>
                    !(
                      item?.is_gift &&
                      item?.type === "bogo" &&
                      item?.campaign === campaign
                    )
                );
                cartChanged = true;
              }

              // Restore discounts on any paid items previously flagged for this campaign
              updatedCart.forEach((item, idx) => {
                if (item.bogo_campaign === campaign) {
                  const {
                    bogo_free_qty,
                    bogo_campaign,
                    _original_discount,
                    ...rest
                  } = item;
                  updatedCart[idx] = {
                    ...rest,
                    discount:
                      _original_discount !== undefined
                        ? _original_discount
                        : rest.discount,
                  };
                  cartChanged = true;
                }
              });
              return;
            }

            // Restore stashed gifts if user toggled back from 'Sale Discount' -> 'BOGO'
            if (
              selectedPoolGiftQty === 0 &&
              stashedGiftsByCampaignRef.current[campaign]?.length > 0
            ) {
              const stashed = stashedGiftsByCampaignRef.current[campaign];
              delete stashedGiftsByCampaignRef.current[campaign];
              let rem = evalResult.giftsAllowed;
              for (const g of stashed) {
                if (rem <= 0) break;
                const poolProd = (promo.explicitFreeProducts || []).find(
                  (fp) => String(fp.product_id) === String(g.product_id)
                );
                if (!poolProd) continue;
                const avail = getAvailableBogoGiftStock(
                  poolProd,
                  updatedCart,
                  campaign
                );
                const restoreQty = Math.min(
                  Number(g.quantity) || 1,
                  avail,
                  rem
                );
                if (restoreQty > 0) {
                  updatedCart.push({ ...g, quantity: restoreQty });
                  rem -= restoreQty;
                  cartChanged = true;
                }
              }
            }

            // Only suppress Sale discounts on the CONSUMED trigger lines AND only when a BOGO free gift is actually in the cart!
            const hasActivePickedGift = updatedCart.some(
              (item) =>
                item?.is_gift &&
                item?.type === "bogo" &&
                item?.campaign === campaign &&
                Number(item.quantity) > 0
            );
            const triggerSet = new Set(triggerIndices);

            qualifyingIndices.forEach((idx) => {
              const item = updatedCart[idx];
              if (!item) return;

              const shouldFlagAsTrigger =
                hasActivePickedGift && triggerSet.has(idx);

              if (shouldFlagAsTrigger) {
                if (
                  item.bogo_campaign !== campaign ||
                  item.discount != null ||
                  item.bogo_free_qty
                ) {
                  const nextItem = {
                    ...item,
                    bogo_campaign: campaign,
                    _original_discount:
                      item._original_discount !== undefined
                        ? item._original_discount
                        : item.discount,
                    discount: null,
                  };
                  delete nextItem.bogo_free_qty;
                  updatedCart[idx] = nextItem;
                  cartChanged = true;
                }
              } else if (item.bogo_campaign === campaign) {
                const {
                  bogo_free_qty,
                  bogo_campaign,
                  _original_discount,
                  ...rest
                } = item;
                updatedCart[idx] = {
                  ...rest,
                  discount:
                    _original_discount !== undefined
                      ? _original_discount
                      : rest.discount,
                };
                cartChanged = true;
              }
            });
            return;
          }

          // ─── MODE B: LEGACY IN-CART DEDUCTION MODE ─────────────────
          if (!qualifies || activeOffer === "sale") {
            qualifyingIndices.forEach((idx) => {
              const item = updatedCart[idx];
              if (
                item.bogo_campaign === campaign &&
                (item.bogo_free_qty ||
                  item._original_discount ||
                  item.bogo_campaign)
              ) {
                const {
                  bogo_free_qty,
                  bogo_campaign,
                  _original_discount,
                  ...rest
                } = item;
                updatedCart[idx] = {
                  ...rest,
                  discount:
                    _original_discount !== undefined
                      ? _original_discount
                      : rest.discount,
                };
                cartChanged = true;
              }
            });
            return;
          }

          const bogoIsActive = desiredFree.length > 0;

          qualifyingIndices.forEach((idx) => {
            const item = updatedCart[idx];
            const desired = desiredFree.find(
              (d) => String(d.product_id) === String(item.product_id)
            );
            const desiredFreeQty = desired?.free_qty || 0;
            const currentFreeQty =
              (item.bogo_campaign === campaign ? item.bogo_free_qty : 0) || 0;

            if (bogoIsActive) {
              const needsDiscountRemoval = item.discount != null;
              const needsFreeQtyUpdate =
                desiredFreeQty !== currentFreeQty ||
                item.bogo_campaign !== campaign;

              if (needsDiscountRemoval || needsFreeQtyUpdate) {
                updatedCart[idx] = {
                  ...item,
                  bogo_campaign: campaign,
                  _original_discount:
                    item._original_discount !== undefined
                      ? item._original_discount
                      : item.discount,
                  discount: null,
                  ...(desiredFreeQty > 0
                    ? { bogo_free_qty: desiredFreeQty }
                    : {}),
                };
                if (desiredFreeQty === 0 && updatedCart[idx].bogo_free_qty) {
                  delete updatedCart[idx].bogo_free_qty;
                }
                cartChanged = true;
              }
            } else if (item.bogo_campaign === campaign) {
              if (
                currentFreeQty > 0 ||
                item._original_discount !== undefined
              ) {
                const {
                  bogo_free_qty,
                  bogo_campaign,
                  _original_discount,
                  ...rest
                } = item;
                updatedCart[idx] = {
                  ...rest,
                  discount:
                    _original_discount !== undefined
                      ? _original_discount
                      : rest.discount,
                };
                cartChanged = true;
              }
            }
          });
        });

        if (cartChanged) {
          setCartProducts(updatedCart);
        }
      }, 60);

      return () => clearTimeout(timer);
    }, [cartProducts, promotions, loading, selectedGifts, offerChoices]); // eslint-disable-line react-hooks/exhaustive-deps

    // ═══════════════════════════════════════════════════════════════════
    // HANDLERS
    // ═══════════════════════════════════════════════════════════════════

    const handleGiftSelection = (
      campaign,
      product,
      quantity,
      selection_rule,
      giftsAllowed
    ) => {
      if (!campaign || !product?.product_id) return;
      const parsedQuantity = Math.max(1, parseInt(quantity) || 1);

      setSelectedGifts((prev) => {
        const currentSelected = prev[campaign] || [];

        if (selection_rule === "customer_select") {
          const currentCount = currentSelected.reduce(
            (sum, g) => sum + (g.quantity || 0),
            0
          );

          if (
            currentCount >= giftsAllowed &&
            !currentSelected.some((g) => g.product_id === product.product_id)
          ) {
            return {
              ...prev,
              [campaign]: [
                { product_id: product.product_id, quantity: parsedQuantity },
              ],
            };
          }
          return {
            ...prev,
            [campaign]: [
              ...currentSelected.filter(
                (g) => g.product_id !== product.product_id
              ),
              { product_id: product.product_id, quantity: parsedQuantity },
            ].filter((g) => g.quantity > 0),
          };
        }

        return {
          ...prev,
          [campaign]: [
            { product_id: product.product_id, quantity: parsedQuantity },
          ],
        };
      });
    };

    const handleQuantityChange = (campaign, product, newQuantity) => {
      const parsedQuantity = Math.max(0, parseInt(newQuantity) || 0);

      if (parsedQuantity === 0) {
        setSelectedGifts((prev) => ({
          ...prev,
          [campaign]: (prev[campaign] || []).filter(
            (g) => g.product_id !== product.product_id
          ),
        }));
        return;
      }

      const promo = promotions.find((p) => p.campaign === campaign);
      if (!promo) return;

      const eligibleProducts = cartProducts.filter((item) =>
        doesItemQualifyForBogoBuy(promo, item)
      );
      const totalQuantity = eligibleProducts.reduce(
        (sum, item) => sum + (item.quantity || 0),
        0
      );
      const giftSets = Math.floor(totalQuantity / promo.buy_quantity);
      const giftsAllowed = giftSets * promo.get_quantity;

      const otherSelected = (selectedGifts[campaign] || [])
        .filter((g) => g.product_id !== product.product_id)
        .reduce((sum, g) => sum + (g.quantity || 0), 0);

      if (parsedQuantity + otherSelected > giftsAllowed) return;

      setSelectedGifts((prev) => ({
        ...prev,
        [campaign]: [
          ...(prev[campaign] || []).filter(
            (g) => g.product_id !== product.product_id
          ),
          { product_id: product.product_id, quantity: parsedQuantity },
        ].filter((g) => g.quantity > 0),
      }));
    };

    const handleOfferChoice = (campaign, choice) => {
      if (!campaign) return;
      setOfferChoices((prev) => ({
        ...prev,
        [campaign]: choice,
      }));
    };

    const handleRemovePoolGift = (campaignSlug, productId) => {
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

    // 1-tap convenience: converts 1 paid unit of an eligible Online Exclusive already in cart into a FREE BOGO gift
    const handleConvertPaidItemToFreeGift = (campaignSlug, candidate) => {
      if (!candidate?.poolProduct) return;
      markBogoCampaignSkipped(campaignSlug, false);

      setCartProducts((prev) => {
        const next = [];
        let converted = false;

        for (let i = 0; i < prev.length; i++) {
          const item = prev[i];
          if (
            !converted &&
            !item?.is_gift &&
            !item?.is_gift_card &&
            String(item?.product_id) ===
              String(candidate.poolProduct.product_id)
          ) {
            converted = true;
            const curQty = Number(item.quantity) || 1;
            if (curQty > 1) {
              next.push({ ...item, quantity: curQty - 1 });
            }
            continue;
          }
          next.push(item);
        }

        if (!converted) return prev;

        const existingGiftIdx = next.findIndex(
          (g) =>
            g?.is_gift &&
            g?.type === "bogo" &&
            g?.campaign === campaignSlug &&
            String(g.product_id) === String(candidate.poolProduct.product_id)
        );

        if (existingGiftIdx !== -1) {
          next[existingGiftIdx] = {
            ...next[existingGiftIdx],
            quantity: (Number(next[existingGiftIdx].quantity) || 1) + 1,
          };
        } else {
          next.push({
            ...candidate.poolProduct,
            price: 0,
            original_price: Number(
              candidate.poolProduct.original_price ??
                candidate.poolProduct.price ??
                0
            ),
            quantity: 1,
            is_gift: true,
            type: "bogo",
            campaign: campaignSlug,
          });
        }

        return next;
      });
    };

    // ═══════════════════════════════════════════════════════════════════
    // RENDER
    // ═══════════════════════════════════════════════════════════════════

    if (loading) return null;

    const nowStr = getCurrentGSTDateTime();

    const activeModalPromo = modalState.campaignSlug
      ? promotions.find((p) => p.campaign === modalState.campaignSlug) || null
      : null;
    const activeModalEval = activeModalPromo
      ? evaluateCampaign(
          activeModalPromo,
          cartProducts,
          selectedGifts[activeModalPromo.campaign],
          offerChoices[activeModalPromo.campaign],
          nowStr
        )
      : null;

    return (
      <div style={{ textTransform: "none" }} dir={isArabic ? "rtl" : "ltr"}>
        {promotions.map((promo) => {
          const {
            campaign,
            name,
            selection_rule,
            free_products,
            buy_quantity,
            get_quantity,
            isGiftPoolMode,
          } = promo;
          if (!campaign) return null;

          const evalResult = evaluateCampaign(
            promo,
            cartProducts,
            selectedGifts[campaign],
            offerChoices[campaign],
            nowStr
          );

          const {
            qualifies,
            qualifyingProducts: eligibleProducts,
            giftsAllowed,
            selectedPoolGifts,
            selectedPoolGiftQty,
            inBagConvertibleCandidate,
            needsSelection,
            hasOverlappingSale,
            saleSavings,
            bogoSavings,
            activeOffer,
          } = evalResult;

          if (!qualifies || giftsAllowed <= 0) return null;

          const displayBuyCount = isGiftPoolMode
            ? Number(buy_quantity || 2)
            : Math.max(1, Number(buy_quantity || 2) - Number(get_quantity || 1));

          const fallbackBogoTitle = isArabic
            ? `اشترِ ${displayBuyCount} واحصل على ${get_quantity} مجاناً`
            : `Buy ${displayBuyCount} Get ${get_quantity} Free`;
          const bogoLabel = name ? he.decode(name) : fallbackBogoTitle;

          // ── Helper: Gift-Pool Picker Card Section (Mode A) ──────────────
          const renderGiftPoolSection = (embeddedInOfferCard = false) => {
            const allPicked = selectedPoolGiftQty >= giftsAllowed;
            const remainingToPick = Math.max(
              0,
              giftsAllowed - selectedPoolGiftQty
            );

            return (
              <div
                style={
                  embeddedInOfferCard
                    ? {
                        marginTop: "12px",
                        paddingTop: "12px",
                        borderTop: "1px solid #e6e2da",
                      }
                    : {
                        background: "#faf9f7",
                        border: "1px solid #dfd8ca",
                        borderRadius: "4px",
                        padding: "12px 14px",
                        marginBottom: "1rem",
                      }
                }
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 600,
                        color: "#171412",
                      }}
                    >
                      {bogoLabel}
                    </div>
                    <div
                      style={{
                        fontSize: "0.76rem",
                        color: "#78716c",
                        marginTop: "2px",
                      }}
                    >
                      {allPicked
                        ? isArabic
                          ? `تم اختيار هديتك المجانية (${selectedPoolGiftQty}/${giftsAllowed})`
                          : `Complimentary fragrance added (${selectedPoolGiftQty}/${giftsAllowed})`
                        : isArabic
                        ? `اختر ${remainingToPick} هدية مجانية قبل إتمام الطلب`
                        : `Select ${remainingToPick} complimentary fragrance${
                            remainingToPick > 1 ? "s" : ""
                          } for your order`}
                    </div>
                  </div>

                  {!allPicked && (
                    <button
                      type="button"
                      onClick={() =>
                        setModalState({
                          campaignSlug: campaign,
                          forcedOpen: false,
                        })
                      }
                      style={{
                        height: "36px",
                        padding: "0 16px",
                        borderRadius: "2px",
                        border: "1px solid #171412",
                        background: "#171412",
                        color: "#ffffff",
                        fontSize: "11px",
                        fontWeight: 600,
                        letterSpacing: "0.09em",
                        textTransform: "uppercase",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {isArabic
                        ? "اختر هديتك المجانية"
                        : "Select Complimentary Gift"}
                    </button>
                  )}
                </div>

                {/* Smart In-Bag Conversion Shortcut if shopper already put an Online Exclusive in cart */}
                {inBagConvertibleCandidate && (
                  <div
                    style={{
                      marginTop: "10px",
                      padding: "8px 12px",
                      borderRadius: "2px",
                      background: "#ffffff",
                      border: "1px solid #e6e2da",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ fontSize: "0.77rem", color: "#4a453f" }}>
                      {isArabic
                        ? `"${he.decode(
                            inBagConvertibleCandidate.poolProduct
                              .product_name_ar ||
                              inBagConvertibleCandidate.poolProduct
                                .product_name ||
                              ""
                          )}" في حقيبتك مؤهل ليكون هديتك المجانية`
                        : `"${he.decode(
                            inBagConvertibleCandidate.poolProduct
                              .product_name || ""
                          )}" in your bag qualifies as complimentary`}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleConvertPaidItemToFreeGift(
                          campaign,
                          inBagConvertibleCandidate
                        )
                      }
                      style={{
                        padding: "4px 10px",
                        borderRadius: "2px",
                        border: "1px solid #171412",
                        background: "transparent",
                        color: "#171412",
                        fontSize: "10.5px",
                        fontWeight: 600,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        cursor: "pointer",
                      }}
                    >
                      {isArabic ? "تطبيق كهدية" : "Apply as Free"}
                    </button>
                  </div>
                )}

                {/* Selected Gift Rows */}
                {selectedPoolGifts.length > 0 && (
                  <div
                    style={{
                      marginTop: "10px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    {selectedPoolGifts.map((giftItem) => {
                      const title = he.decode(
                        (isArabic && giftItem.product_name_ar
                          ? giftItem.product_name_ar
                          : giftItem.product_name) || ""
                      );
                      const origVal =
                        Number(giftItem.original_price ?? 0) *
                        (Number(giftItem.quantity) || 1);

                      return (
                        <div
                          key={`co-bogo-${campaign}-${giftItem.product_id}`}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            background: "#ffffff",
                            border: "1px solid #e6e2da",
                            borderRadius: "2px",
                            padding: "6px 10px",
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={buildGiftThumbUrl(giftItem.image)}
                            alt={title}
                            style={{
                              width: "36px",
                              height: "40px",
                              objectFit: "contain",
                              background: "#ffffff",
                              flexShrink: 0,
                            }}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src =
                                "/assets/images/ahmed-favicon.png";
                            }}
                          />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: "0.8125rem",
                                fontWeight: 500,
                                color: "#171412",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {title}
                              {Number(giftItem.quantity) > 1
                                ? ` ×${giftItem.quantity}`
                                : ""}
                            </div>
                            <div
                              style={{
                                fontSize: "0.75rem",
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                              }}
                            >
                              <span
                                style={{ color: "#8a6422", fontWeight: 500 }}
                              >
                                {isArabic ? "هدية مجانية" : "Complimentary"}
                              </span>
                              {origVal > 0 && (
                                <span
                                  style={{
                                    color: "#9ca3af",
                                    textDecoration: "line-through",
                                  }}
                                >
                                  {origVal.toFixed(2)} {currencySymbol}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({
                                campaignSlug: campaign,
                                forcedOpen: false,
                              })
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#171412",
                              fontSize: "11.5px",
                              textDecoration: "underline",
                              textUnderlineOffset: "3px",
                              padding: "2px 4px",
                              cursor: "pointer",
                            }}
                          >
                            {isArabic ? "تغيير" : "Change"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRemovePoolGift(
                                campaign,
                                giftItem.product_id
                              )
                            }
                            aria-label={
                              isArabic ? `إزالة ${title}` : `Remove ${title}`
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#78716c",
                              fontSize: "16px",
                              lineHeight: 1,
                              padding: "4px 6px",
                              cursor: "pointer",
                            }}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          };

          // ── Helper: Legacy In-Cart Deduction Swiper (Mode B) ────────────
          const freeProductsInCart = eligibleProducts.filter(
            (item) => item.bogo_campaign === campaign && item.bogo_free_qty > 0
          );
          const freeProduct = freeProductsInCart[0] || null;
          const purchasedProductIds = eligibleProducts.map((p) =>
            String(p.product_id)
          );
          const candidateGifts = (free_products || []).filter((fp) =>
            purchasedProductIds.includes(String(fp.product_id))
          );

          const renderLegacyGiftSelectionSwiper = () => (
            <div
              className={hasOverlappingSale ? "mt-3 pt-3" : "mb-6"}
              style={
                hasOverlappingSale ? { borderTop: "1px solid #e8e2d9" } : {}
              }
            >
              <h4 className="font-bold mb-3">
                <span
                  className="t-subtitle"
                  style={{
                    color: "#000000",
                    fontSize: hasOverlappingSale ? "15px" : "18px",
                    lineHeight: "1.5rem",
                    textAlign: "center",
                  }}
                >
                  {freeProduct
                    ? isArabic
                      ? `تم تطبيق عرض ${bogoLabel}!`
                      : `Your ${bogoLabel} offer has been applied!`
                    : isArabic
                    ? `اختر هديتك المجانية لعرض ${bogoLabel} (اختر ${giftsAllowed})`
                    : `Select your free gift for ${bogoLabel} (Choose ${giftsAllowed} item${
                        giftsAllowed > 1 ? "s" : ""
                      })`}
                </span>
              </h4>
              <Swiper
                {...swiperOptions}
                className="swiper-container js-swiper-slider"
                data-settings=""
              >
                {candidateGifts.map((product) => {
                  const cartItem = eligibleProducts.find(
                    (item) =>
                      String(item.product_id) === String(product.product_id)
                  );
                  const isSelected =
                    cartItem?.bogo_campaign === campaign &&
                    cartItem?.bogo_free_qty > 0;

                  return (
                    <SwiperSlide
                      key={product.product_id}
                      className="swiper-slide product-card"
                    >
                      <div className="pc__img-wrapper">
                        <Image
                          src={`${process.env.NEXT_PUBLIC_API_URL}storage/${product.image}`}
                          alt={he.decode(product.product_name || "Product")}
                          width="330"
                          height="400"
                          className="pc__img"
                          loading="lazy"
                        />
                        {isSelected && selection_rule === "customer_select" ? (
                          <div className="pc__atc btn anim_appear-bottom btn position-absolute border-0 text-uppercase fw-medium js-add-cart js-open-aside flex items-center mt-2 space-x-2">
                            <span className="text-gray-700 font-medium">
                              Selected (Qty):
                            </span>
                            <input
                              id={`quantity-${product.product_id}`}
                              type="number"
                              min="1"
                              max={giftsAllowed}
                              value={cartItem?.bogo_free_qty || 1}
                              onChange={(e) =>
                                handleQuantityChange(
                                  campaign,
                                  product,
                                  e.target.value
                                )
                              }
                              className="w-16 p-1 border rounded text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                              aria-label={`Quantity for ${he.decode(
                                product.product_name || ""
                              )}`}
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleGiftSelection(
                                campaign,
                                product,
                                selection_rule === "customer_select"
                                  ? 1
                                  : parseInt(giftsAllowed),
                                selection_rule,
                                giftsAllowed
                              )
                            }
                            className={`pc__atc btn anim_appear-bottom btn position-absolute border-0 text-uppercase fw-medium js-add-cart js-open-aside ${
                              isSelected ? "bg-gray-400" : "bg-blue-500"
                            }`}
                            aria-label={`${
                              isSelected ? "Already selected" : "Select"
                            } ${he.decode(
                              product.product_name || ""
                            )} as free gift`}
                            disabled={isSelected}
                          >
                            {isSelected ? "✓ FREE" : "Select as Free"}
                          </button>
                        )}
                      </div>
                      <div className="pc__info position-relative">
                        <h3 className="pc__title">
                          {he.decode(product.product_name || "")}
                        </h3>
                        <p className="pc__category">
                          {isSelected
                            ? "FREE!"
                            : `${currencySymbol} ${Number(
                                product.price || 0
                              ).toFixed(2)}`}
                        </p>
                      </div>
                    </SwiperSlide>
                  );
                })}
              </Swiper>
            </div>
          );

          // ─── CASE 1: BOTH SALE DISCOUNT & BOGO APPLY — SHOW OFFER SELECTOR ───
          if (hasOverlappingSale) {
            const isBogoChosen = activeOffer === "bogo";
            const isSaleChosen = activeOffer === "sale";

            const freeItemsSummary = isGiftPoolMode
              ? selectedPoolGifts.length > 0
                ? selectedPoolGifts
                    .map(
                      (fp) =>
                        `${he.decode(
                          (isArabic && fp.product_name_ar
                            ? fp.product_name_ar
                            : fp.product_name) || ""
                        )}${Number(fp.quantity) > 1 ? ` ×${fp.quantity}` : ""}`
                    )
                    .join(", ")
                : null
              : freeProductsInCart.length > 0
              ? freeProductsInCart
                  .map(
                    (fp) =>
                      `${he.decode(fp.product_name || "")}${
                        fp.bogo_free_qty > 1 ? ` ×${fp.bogo_free_qty}` : ""
                      }`
                  )
                  .join(", ")
              : null;

            return (
              <div
                key={campaign}
                style={{
                  background: "#faf9f7",
                  border: "1px solid #e8e2d9",
                  borderRadius: "8px",
                  padding: "12px 14px",
                  marginBottom: "1rem",
                  textTransform: "none",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: "8px",
                    flexWrap: "wrap",
                    marginBottom: "8px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: "#a67b30",
                    }}
                  >
                    {isArabic ? "اختر العرض" : "Select Offer"}
                  </span>
                  <span style={{ fontSize: "0.75rem", color: "#666" }}>
                    {isArabic
                      ? "لا يمكن الجمع بين العرضين على نفس المنتجات"
                      : "Offers cannot be combined on the same trigger items"}
                  </span>
                </div>

                <div
                  role="radiogroup"
                  aria-label={isArabic ? "اختر العرض" : "Select offer"}
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: "10px",
                  }}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isBogoChosen}
                    onClick={() => handleOfferChoice(campaign, "bogo")}
                    style={{
                      textAlign: isArabic ? "right" : "left",
                      padding: "10px 12px",
                      borderRadius: "6px",
                      border: isBogoChosen
                        ? "1.5px solid #a67b30"
                        : "1px solid #e0dbd2",
                      background: isBogoChosen ? "#fffbf4" : "#ffffff",
                      cursor: "pointer",
                      transition:
                        "border-color 0.15s ease, background 0.15s ease",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      width: "100%",
                    }}
                  >
                    <span
                      style={{
                        width: "16px",
                        height: "16px",
                        borderRadius: "50%",
                        border: `1px solid ${
                          isBogoChosen ? "#a67b30" : "#d1d5db"
                        }`,
                        background: "#fff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {isBogoChosen && (
                        <span
                          style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            background: "#a67b30",
                          }}
                        />
                      )}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.84rem",
                            fontWeight: 600,
                            color: "#222",
                          }}
                        >
                          {bogoLabel}
                        </span>
                        <span
                          style={{
                            fontSize: "0.8125rem",
                            fontWeight: 600,
                            color: isBogoChosen ? "#a67b30" : "#555",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {isGiftPoolMode && selectedPoolGiftQty === 0
                            ? isArabic
                              ? `حتى -${bogoSavings.toFixed(2)} ${currencySymbol}`
                              : `Up to -${bogoSavings.toFixed(2)} ${currencySymbol}`
                            : `-${bogoSavings.toFixed(2)} ${currencySymbol}`}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "#666",
                          marginTop: "2px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {isBogoChosen && freeItemsSummary
                          ? isArabic
                            ? `مجاناً: ${freeItemsSummary}`
                            : `Free: ${freeItemsSummary}`
                          : needsSelection
                          ? isArabic
                            ? `اختر ${giftsAllowed} هدية مجانية بالأسفل`
                            : `Choose ${giftsAllowed} free gift${
                                giftsAllowed > 1 ? "s" : ""
                              } below`
                          : isArabic
                          ? `${giftsAllowed} منتج مجاني`
                          : `${giftsAllowed} free item${
                              giftsAllowed > 1 ? "s" : ""
                            }`}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSaleChosen}
                    onClick={() => handleOfferChoice(campaign, "sale")}
                    style={{
                      textAlign: isArabic ? "right" : "left",
                      padding: "10px 12px",
                      borderRadius: "6px",
                      border: isSaleChosen
                        ? "1.5px solid #a67b30"
                        : "1px solid #e0dbd2",
                      background: isSaleChosen ? "#fffbf4" : "#ffffff",
                      cursor: "pointer",
                      transition:
                        "border-color 0.15s ease, background 0.15s ease",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      width: "100%",
                    }}
                  >
                    <span
                      style={{
                        width: "16px",
                        height: "16px",
                        borderRadius: "50%",
                        border: `1px solid ${
                          isSaleChosen ? "#a67b30" : "#d1d5db"
                        }`,
                        background: "#fff",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {isSaleChosen && (
                        <span
                          style={{
                            width: "8px",
                            height: "8px",
                            borderRadius: "50%",
                            background: "#a67b30",
                          }}
                        />
                      )}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          justifyContent: "space-between",
                          gap: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.84rem",
                            fontWeight: 600,
                            color: "#222",
                          }}
                        >
                          {isArabic ? "خصم التخفيضات" : "Sale Discount"}
                        </span>
                        <span
                          style={{
                            fontSize: "0.8125rem",
                            fontWeight: 600,
                            color: isSaleChosen ? "#a67b30" : "#555",
                            whiteSpace: "nowrap",
                          }}
                        >
                          -{saleSavings.toFixed(2)} {currencySymbol}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: "0.75rem",
                          color: "#666",
                          marginTop: "2px",
                        }}
                      >
                        {isArabic
                          ? "الاحتفاظ بسعر التخفيض على المنتجات"
                          : "Keep product sale prices"}
                      </div>
                    </div>
                  </button>
                </div>

                {isBogoChosen &&
                  (isGiftPoolMode
                    ? renderGiftPoolSection(true)
                    : needsSelection && renderLegacyGiftSelectionSwiper())}
              </div>
            );
          }

          // ─── CASE 2: NO OVERLAPPING SALE — STANDARD BOGO UI ──────────────
          if (isGiftPoolMode) {
            return (
              <React.Fragment key={campaign}>
                {renderGiftPoolSection(false)}
              </React.Fragment>
            );
          }

          if (needsSelection) {
            return (
              <div key={campaign}>{renderLegacyGiftSelectionSwiper()}</div>
            );
          }

          if (freeProduct) {
            const freeItemsText = freeProductsInCart
              .map(
                (fp) =>
                  `${he.decode(fp.product_name || "")}${
                    fp.bogo_free_qty > 1 ? ` (×${fp.bogo_free_qty})` : ""
                  }`
              )
              .join(", ");
            return (
              <div key={campaign} className="mb-4">
                <div
                  style={{
                    background: "#FCF9F2",
                    border: "1px solid #D9C382",
                    borderRadius: "8px",
                    padding: "11px 14px",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    color: "#1F1A12",
                  }}
                >
                  {isArabic
                    ? `🎉 تم تطبيق عرض ${bogoLabel}! مجاناً: ${freeItemsText}`
                    : `🎉 Your ${bogoLabel} offer has been applied! ${freeItemsText} ${
                        freeProductsInCart.length > 1 ? "are" : "is"
                      } FREE.`}
                </div>
              </div>
            );
          }

          return null;
        })}

        {activeModalPromo && activeModalEval && (
          <BogoGiftPickerModal
            isOpen={Boolean(activeModalPromo)}
            onClose={() =>
              setModalState({ campaignSlug: null, forcedOpen: false })
            }
            campaign={activeModalPromo}
            freeQtyAllowed={activeModalEval.giftsAllowed}
            paidQualifyingQty={activeModalEval.qualifyingProducts.reduce(
              (sum, p) => sum + (Number(p.quantity) || 0),
              0
            )}
            forcedOpen={modalState.forcedOpen}
            onProceedOrder={() => {
              setModalState({ campaignSlug: null, forcedOpen: false });
              if (typeof onProceedOrder === "function") {
                onProceedOrder();
              }
            }}
          />
        )}
      </div>
    );
  }
);

BOGOFeature.displayName = "BOGOFeature";

export default BOGOFeature;
