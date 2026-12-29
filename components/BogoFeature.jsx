import React, { useState, useEffect, useRef, useMemo } from 'react';
import Image from 'next/image';
import { Navigation, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { useContextElement } from '@/context/Context';
import { useMenu } from '@/context/MenuContext';
import { useUser } from '@/context/UserContext';
import { loadBogoCampaigns, clearBogoCampaignCache } from '@/utils/bogo';
import { useLocale } from 'next-intl';
import he from 'he';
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
  if (discount.discount_type === 'percent') {
    return Number(discount.value || 0) > 0;
  }
  if (discount.discount_type === 'amount') {
    return discount.final_price != null && Number(discount.final_price) >= 0;
  }
  return false;
};

const getItemSaleSavings = (item, currentDateTimeStr) => {
  if (!item || item.is_gift || item.is_gift_card) return 0;
  const rawDiscount = item._original_discount || item.discount;
  if (!isDiscountActive(rawDiscount, currentDateTimeStr)) return 0;

  const basePrice = Number(item.price || 0);
  const qty = Number(item.quantity || 0);
  if (basePrice <= 0 || qty <= 0) return 0;

  let discounted = basePrice;
  if (rawDiscount.discount_type === 'percent') {
    discounted = basePrice - (basePrice * Number(rawDiscount.value || 0)) / 100;
  } else if (rawDiscount.discount_type === 'amount') {
    discounted = Number(rawDiscount.final_price || 0);
  }
  const unitSalePrice = Number(discounted.toFixed(2));
  return Number((Math.max(0, basePrice - unitSalePrice) * qty).toFixed(2));
};

const evaluateCampaign = (promo, cart, selectedGiftsForCampaign, userChoice, currentDateTimeStr) => {
  const { buy_quantity, get_quantity, selection_rule, buy_products, free_products, campaign } = promo;

  const qualifyingIndices = [];
  cart.forEach((item, idx) => {
    if (!item.is_gift && buy_products.some((b) => String(b.product_id) === String(item.product_id))) {
      qualifyingIndices.push(idx);
    }
  });

  const qualifyingProducts = qualifyingIndices.map((idx) => cart[idx]);
  const totalQuantity = qualifyingProducts.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const giftSets = Math.floor(totalQuantity / buy_quantity);
  const giftsAllowed = giftSets * get_quantity;

  const candidateIndices = qualifyingIndices.filter((idx) =>
    free_products.some((fp) => String(fp.product_id) === String(cart[idx].product_id))
  );
  const candidateProducts = candidateIndices.map((idx) => cart[idx]);

  if (giftsAllowed <= 0 || candidateProducts.length === 0) {
    return {
      qualifies: false,
      qualifyingIndices,
      qualifyingProducts,
      candidateProducts,
      giftsAllowed: 0,
      needsSelection: false,
      hasOverlappingSale: false,
      saleSavings: 0,
      bogoSavings: 0,
      recommendedOffer: 'bogo',
      activeOffer: 'bogo',
      desiredFree: [],
    };
  }

  const prices = candidateProducts.map((p) => Number(p.price) || 0);
  const hasDifferentPrices = new Set(prices).size > 1;
  // Prompting to choose between equal-priced items already in the cart changes neither
  // the items received nor the order total — only prompt when customer_select is used
  // and candidate items actually have different prices.
  const needsSelection =
    selection_rule === 'customer_select' && hasDifferentPrices && giftsAllowed > 0;

  // Cheapest eligible free items (used for auto-select and baseline BOGO value)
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

  // User-selected free items (for customer_select or equal-price least_expensive)
  const selectedFree = [];
  const selected = selectedGiftsForCampaign || [];
  if (selected.length > 0) {
    let remSel = giftsAllowed;
    for (const sel of selected) {
      if (remSel <= 0) break;
      const product = qualifyingProducts.find((p) => String(p.product_id) === String(sel.product_id));
      if (product) {
        const freeQty = Math.min(sel.quantity || get_quantity, Number(product.quantity) || 0, remSel);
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
    rawBogoSavings = autoCheapestFree.reduce((sum, d) => sum + d.free_qty * d.price, 0);
  } else if (selectedFree.length > 0) {
    rawBogoSavings = selectedFree.reduce((sum, d) => sum + d.free_qty * d.price, 0);
    const selectedTotalQty = selectedFree.reduce((sum, d) => sum + d.free_qty, 0);
    let unpicked = Math.max(0, giftsAllowed - selectedTotalQty);
    if (unpicked > 0) {
      for (const cand of sortedCandidates) {
        if (unpicked <= 0) break;
        const alreadyUsed = selectedFree.find((s) => String(s.product_id) === String(cand.product_id))?.free_qty || 0;
        const avail = Math.max(0, cand.qty - alreadyUsed);
        const take = Math.min(avail, unpicked);
        if (take > 0) {
          rawBogoSavings += take * cand.price;
          unpicked -= take;
        }
      }
    }
  } else {
    rawBogoSavings = autoCheapestFree.reduce((sum, d) => sum + d.free_qty * d.price, 0);
  }

  const bogoSavings = Number(rawBogoSavings.toFixed(2));
  const saleSavings = Number(
    qualifyingProducts.reduce((sum, item) => sum + getItemSaleSavings(item, currentDateTimeStr), 0).toFixed(2)
  );

  const hasOverlappingSale = saleSavings > 0 && bogoSavings > 0;
  const recommendedOffer = bogoSavings >= saleSavings ? 'bogo' : 'sale';
  const activeOffer = hasOverlappingSale ? (userChoice || recommendedOffer) : 'bogo';
  const desiredFree = activeOffer === 'bogo' ? (needsSelection ? selectedFree : autoCheapestFree) : [];

  return {
    qualifies: true,
    qualifyingIndices,
    qualifyingProducts,
    candidateProducts,
    giftsAllowed,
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

const BOGOFeature = ({ onOverlappingCampaignsChange }) => {
  const { cartProducts, setCartProducts, setPromotionsContext } = useContextElement();
  const { currency } = useMenu();
  const userCtx = useUser();
  const userId = userCtx?.user?.id ?? null;
  const isLoggedIn = Boolean(userCtx?.isLoggedIn);
  const authLoading = Boolean(userCtx?.authLoading);
  const locale = useLocale();
  const isArabic = locale === 'ar';
  const currencySymbol = currency?.symbol || 'AED';

  const [selectedGifts, setSelectedGifts] = useState({});
  // { [campaign]: 'bogo' | 'sale' } — only populated when user manually clicks an option
  const [offerChoices, setOfferChoices] = useState({});
  const [promotions, setPromotions] = useState([]);
  const [loading, setLoading] = useState(true);
  const latestCartRef = useRef(cartProducts);
  const prevOverlapKeyRef = useRef('');

  // Keep latestCartRef in sync for cleanup
  useEffect(() => {
    latestCartRef.current = cartProducts;
  }, [cartProducts]);

  // ✅ Cleanup on unmount: remove BOGO flags and restore original discounts
  useEffect(() => {
    return () => {
      const currentCart = latestCartRef.current;
      if (!currentCart?.length) return;

      const hasBOGOChanges = currentCart.some(
        (item) => item.bogo_free_qty || item._original_discount || (item.is_gift && item.type === 'bogo')
      );
      if (!hasBOGOChanges) return;

      // Remove old-style BOGO gifts and FOC gifts AND restore BOGO flags
      const cleanedCart = currentCart
        .filter((item) => !item.is_gift) // Remove all gift items on checkout unmount
        .map((item) => {
          if (item.bogo_free_qty || item._original_discount || item.bogo_campaign) {
            const { bogo_free_qty, bogo_campaign, _original_discount, ...rest } = item;
            return {
              ...rest,
              discount: _original_discount || rest.discount,
            };
          }
          return item;
        });

      // console.log('000 Cleanup on unmount: removing BOGO flags, restoring discounts');
      setCartProducts(cleanedCart);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ✅ On mount: clean up any old-style BOGO gift items from previous sessions
  useEffect(() => {
    if (!cartProducts?.length) return;
    const hasOldBOGOGifts = cartProducts.some(
      (item) => item.is_gift && item.type === 'bogo'
    );
    if (hasOldBOGOGifts) {
      const cleaned = cartProducts.filter(
        (item) => !(item.is_gift && item.type === 'bogo')
      );
      // console.log('000 Cleaned old-style BOGO gift items from cart');
      setCartProducts(cleaned);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ✅ Fetch BOGO promotion rules (auth-aware via apiClient for Testing Gate)
  useEffect(() => {
    let active = true;

    const fetchBogoRules = async (forceRefresh = true) => {
      try {
        const rawList = await loadBogoCampaigns({ forceRefresh });
        if (!active) return;
        const validPromotions = (rawList || [])
          .filter((promo) => promo.campaign && promo.buy_products)
          .map((promo) => ({
            ...promo,
            free_products:
              promo.free_products && promo.free_products.length > 0
                ? promo.free_products
                : promo.buy_products,
          }));
        setPromotions(validPromotions);
        setPromotionsContext(validPromotions);
      } catch (error) {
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

    if (typeof window !== 'undefined') {
      window.addEventListener('auth-token-changed', handleAuthChange);
      window.addEventListener('user-logged-out', handleLogout);
    }

    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('auth-token-changed', handleAuthChange);
        window.removeEventListener('user-logged-out', handleLogout);
      }
    };
  }, [setPromotionsContext, userId, isLoggedIn, authLoading]);

  // ✅ Clean non-special products ONCE after promotions load
  useEffect(() => {
    if (loading || !promotions.length || !cartProducts?.length) return;

    const updated = cartProducts.map((item) => {
      const isBogo = promotions.some((promo) =>
        [...promo.buy_products, ...(promo.free_products || [])].some(
          (b) => b.product_id === item.product_id
        )
      );
      const isDiscount = item.discount != null;

      if (isBogo || isDiscount) {
        return item; // keep coupon
      }

      // Remove coupon only for normal products
      const { is_coupon, ...rest } = item;
      return rest;
    });

    const hasChanged = JSON.stringify(cartProducts) !== JSON.stringify(updated);
    if (hasChanged) {
      setCartProducts(updated);
    }
  }, [promotions, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Report unlocked campaigns that have an overlapping sale so Checkout can hide duplicate BogoProgress banners
  const overlappingCampaignIds = useMemo(() => {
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
        return evalResult.qualifies && evalResult.hasOverlappingSale;
      })
      .map((promo) => promo.campaign);
  }, [promotions, cartProducts, selectedGifts, offerChoices, loading]);

  useEffect(() => {
    if (!onOverlappingCampaignsChange) return;
    const key = overlappingCampaignIds.join(',');
    if (prevOverlapKeyRef.current !== key) {
      prevOverlapKeyRef.current = key;
      onOverlappingCampaignsChange(overlappingCampaignIds);
    }
  }, [overlappingCampaignIds, onOverlappingCampaignsChange]);

  // ═══════════════════════════════════════════════════════════════════
  // ✅ MAIN BOGO PROCESSING — "bogo_free_qty" approach
  //    Instead of adding separate gift items, we flag the cheapest
  //    qualifying product with bogo_free_qty. The price calculation
  //    in Context.jsx uses (qty - bogo_free_qty) as the paid quantity.
  //    When both Sale and BOGO apply, respects user choice or auto-picks
  //    whichever offer saves the customer more.
  // ═══════════════════════════════════════════════════════════════════
  useEffect(() => {
    if (loading) return;

    const timer = setTimeout(() => {
      let updatedCart = cartProducts.map((item) => ({ ...item }));
      let cartChanged = false;
      const nowStr = getCurrentGSTDateTime();
      const activeCampaignSet = new Set(promotions.map((p) => p.campaign).filter(Boolean));

      // Clean up any BOGO flags belonging to campaigns that are no longer active/visible (e.g. after logout from a test-gated promotion)
      updatedCart.forEach((item, idx) => {
        if (item.bogo_campaign && !activeCampaignSet.has(item.bogo_campaign)) {
          const { bogo_free_qty, bogo_campaign, _original_discount, ...rest } = item;
          updatedCart[idx] = {
            ...rest,
            discount: _original_discount || rest.discount,
          };
          cartChanged = true;
        }
      });

      promotions.forEach((promo) => {
        const { campaign } = promo;
        if (!campaign) return;

        const evalResult = evaluateCampaign(
          promo,
          updatedCart,
          selectedGifts[campaign],
          offerChoices[campaign],
          nowStr
        );

        const { qualifies, qualifyingIndices, activeOffer, desiredFree } = evalResult;

        // ─── BOGO DOESN'T QUALIFY OR SALE OFFER SELECTED ─────────────
        if (!qualifies || activeOffer === 'sale') {
          qualifyingIndices.forEach((idx) => {
            const item = updatedCart[idx];
            if (item.bogo_campaign === campaign && (item.bogo_free_qty || item._original_discount || item.bogo_campaign)) {
              const { bogo_free_qty, bogo_campaign, _original_discount, ...rest } = item;
              updatedCart[idx] = {
                ...rest,
                discount: _original_discount || rest.discount,
              };
              cartChanged = true;
            }
          });
          return;
        }

        // ─── BOGO SELECTED & QUALIFIES ───────────────────────────────
        // When BOGO is active (desiredFree has items), ALL qualifying products
        // in this campaign have their discounts removed — not just the free one.
        const bogoIsActive = desiredFree.length > 0;

        qualifyingIndices.forEach((idx) => {
          const item = updatedCart[idx];
          const desired = desiredFree.find((d) => String(d.product_id) === String(item.product_id));
          const desiredFreeQty = desired?.free_qty || 0;
          const currentFreeQty = (item.bogo_campaign === campaign ? item.bogo_free_qty : 0) || 0;

          if (bogoIsActive) {
            // ── BOGO is active: remove discount from ALL qualifying products ──
            const needsDiscountRemoval = item.discount != null;
            const needsFreeQtyUpdate = desiredFreeQty !== currentFreeQty || item.bogo_campaign !== campaign;

            if (needsDiscountRemoval || needsFreeQtyUpdate) {
              updatedCart[idx] = {
                ...item,
                bogo_campaign: campaign,
                _original_discount: item._original_discount || item.discount,
                discount: null,
                ...(desiredFreeQty > 0 ? { bogo_free_qty: desiredFreeQty } : {}),
              };
              if (desiredFreeQty === 0 && updatedCart[idx].bogo_free_qty) {
                delete updatedCart[idx].bogo_free_qty;
              }
              cartChanged = true;
            }
          } else if (item.bogo_campaign === campaign) {
            // ── BOGO not active (no selection yet or cleared): restore ──
            if (currentFreeQty > 0 || item._original_discount) {
              const { bogo_free_qty, bogo_campaign, _original_discount, ...rest } = item;
              updatedCart[idx] = {
                ...rest,
                discount: _original_discount || rest.discount,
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
  // ✅ HANDLERS
  // ═══════════════════════════════════════════════════════════════════

  const handleGiftSelection = (campaign, product, quantity, selection_rule, giftsAllowed) => {
    if (!campaign || !product?.product_id) return;

    const parsedQuantity = Math.max(1, parseInt(quantity) || 1);

    setSelectedGifts((prev) => {
      const currentSelected = prev[campaign] || [];

      if (selection_rule === 'customer_select') {
        const currentCount = currentSelected.reduce((sum, g) => sum + (g.quantity || 0), 0);

        if (currentCount >= giftsAllowed && !currentSelected.some((g) => g.product_id === product.product_id)) {
          // Replace: clear previous and set new one
          return {
            ...prev,
            [campaign]: [{ product_id: product.product_id, quantity: parsedQuantity }],
          };
        } else {
          // Add or update
          return {
            ...prev,
            [campaign]: [
              ...currentSelected.filter((g) => g.product_id !== product.product_id),
              { product_id: product.product_id, quantity: parsedQuantity },
            ].filter((g) => g.quantity > 0),
          };
        }
      } else {
        // least_expensive with same price — replace selection
        return {
          ...prev,
          [campaign]: [{ product_id: product.product_id, quantity: parsedQuantity }],
        };
      }
    });
  };

  const handleQuantityChange = (campaign, product, newQuantity) => {
    const parsedQuantity = Math.max(0, parseInt(newQuantity) || 0);

    if (parsedQuantity === 0) {
      // Remove selection
      setSelectedGifts((prev) => ({
        ...prev,
        [campaign]: (prev[campaign] || []).filter((g) => g.product_id !== product.product_id),
      }));
      return;
    }

    // Validate against giftsAllowed
    const promo = promotions.find((p) => p.campaign === campaign);
    if (!promo) return;

    const eligibleProducts = cartProducts.filter(
      (item) => !item.is_gift && promo.buy_products.some((b) => b.product_id === item.product_id)
    );
    const totalQuantity = eligibleProducts.reduce((sum, item) => sum + (item.quantity || 0), 0);
    const giftSets = Math.floor(totalQuantity / promo.buy_quantity);
    const giftsAllowed = giftSets * promo.get_quantity;

    const otherSelected = (selectedGifts[campaign] || [])
      .filter((g) => g.product_id !== product.product_id)
      .reduce((sum, g) => sum + (g.quantity || 0), 0);

    if (parsedQuantity + otherSelected > giftsAllowed) return;

    setSelectedGifts((prev) => ({
      ...prev,
      [campaign]: [
        ...(prev[campaign] || []).filter((g) => g.product_id !== product.product_id),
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

  // ═══════════════════════════════════════════════════════════════════
  // ✅ RENDER
  // ═══════════════════════════════════════════════════════════════════

  if (loading) return null;

  const nowStr = getCurrentGSTDateTime();

  return (
    <div className="" style={{ textTransform: 'none' }} dir={isArabic ? 'rtl' : 'ltr'}>
      {promotions.map((promo) => {
        const { campaign, name, selection_rule, free_products, buy_quantity, get_quantity } = promo;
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
          needsSelection,
          hasOverlappingSale,
          saleSavings,
          bogoSavings,
          recommendedOffer,
          activeOffer,
        } = evalResult;

        if (!qualifies || giftsAllowed <= 0) return null;

        // Free product(s) currently marked in cart for this campaign
        const freeProductsInCart = eligibleProducts.filter(
          (item) => item.bogo_campaign === campaign && item.bogo_free_qty > 0
        );
        const freeProduct = freeProductsInCart[0] || null;

        // Candidate products from free_products that are in the cart
        const purchasedProductIds = eligibleProducts.map((p) => String(p.product_id));
        const candidateGifts = free_products.filter((fp) =>
          purchasedProductIds.includes(String(fp.product_id))
        );

        const fallbackBogoTitle = isArabic
          ? `اشترِ ${Math.max(1, Number(buy_quantity || 2) - Number(get_quantity || 1))} واحصل على ${get_quantity} مجاناً`
          : `Buy ${Math.max(1, Number(buy_quantity || 2) - Number(get_quantity || 1))} Get ${get_quantity} Free`;
        const bogoLabel = name || fallbackBogoTitle;

        const renderGiftSelectionSwiper = () => (
          <div className={hasOverlappingSale ? "mt-3 pt-3" : "mb-6"} style={hasOverlappingSale ? { borderTop: '1px solid #e8e2d9' } : {}}>
            <h4 className="font-bold mb-3">
              <span
                className="t-subtitle"
                style={{
                  color: '#000000',
                  fontSize: hasOverlappingSale ? '15px' : '18px',
                  lineHeight: '1.5rem',
                  textAlign: 'center',
                }}
              >
                {freeProduct
                  ? (isArabic
                    ? `تم تطبيق عرض ${bogoLabel}!`
                    : `Your ${bogoLabel} offer has been applied!`)
                  : (isArabic
                    ? `اختر هديتك المجانية لعرض ${bogoLabel} (اختر ${giftsAllowed})`
                    : `Select your free gift for ${bogoLabel} (Choose ${giftsAllowed} item${giftsAllowed > 1 ? 's' : ''})`)
                }
              </span>
            </h4>
            <Swiper
              {...swiperOptions}
              className="swiper-container js-swiper-slider"
              data-settings=""
            >
              {candidateGifts.map((product) => {
                const cartItem = eligibleProducts.find(
                  (item) => String(item.product_id) === String(product.product_id)
                );
                const isSelected = cartItem?.bogo_campaign === campaign && cartItem?.bogo_free_qty > 0;

                return (
                  <SwiperSlide key={product.product_id} className="swiper-slide product-card">
                    <div className="pc__img-wrapper">
                      <Image
                        src={`${process.env.NEXT_PUBLIC_API_URL}storage/${product.image}`}
                        alt={he.decode(product.product_name)}
                        width="330"
                        height="400"
                        className="pc__img"
                        loading="lazy"
                      />
                      {isSelected && selection_rule === 'customer_select' ? (
                        <div className="pc__atc btn anim_appear-bottom btn position-absolute border-0 text-uppercase fw-medium js-add-cart js-open-aside flex items-center mt-2 space-x-2">
                          <span className="text-gray-700 font-medium">Selected (Qty):</span>
                          <input
                            id={`quantity-${product.product_id}`}
                            type="number"
                            min="1"
                            max={giftsAllowed}
                            value={cartItem?.bogo_free_qty || 1}
                            onChange={(e) => handleQuantityChange(campaign, product, e.target.value)}
                            className="w-16 p-1 border rounded text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                            aria-label={`Quantity for ${he.decode(product.product_name)}`}
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleGiftSelection(
                              campaign,
                              product,
                              selection_rule === 'customer_select' ? 1 : parseInt(giftsAllowed),
                              selection_rule,
                              giftsAllowed
                            )
                          }
                          className={`pc__atc btn anim_appear-bottom btn position-absolute border-0 text-uppercase fw-medium js-add-cart js-open-aside ${isSelected ? 'bg-gray-400' : 'bg-blue-500'
                            }`}
                          aria-label={`${isSelected ? 'Already selected' : 'Select'} ${he.decode(product.product_name)} as free gift`}
                          disabled={isSelected}
                        >
                          {isSelected ? '✓ FREE' : 'Select as Free'}
                        </button>
                      )}
                    </div>
                    <div className="pc__info position-relative">
                      <h3 className="pc__title">{he.decode(product.product_name)}</h3>
                      <p className="pc__category">
                        {isSelected ? 'FREE!' : `${currencySymbol} ${Number(product.price).toFixed(2)}`}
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
          const isBogoChosen = activeOffer === 'bogo';
          const isSaleChosen = activeOffer === 'sale';

          const freeItemsSummary = freeProductsInCart.length > 0
            ? freeProductsInCart
              .map((fp) => `${he.decode(fp.product_name || '')}${fp.bogo_free_qty > 1 ? ` ×${fp.bogo_free_qty}` : ''}`)
              .join(', ')
            : null;

          return (
            <div
              key={campaign}
              style={{
                background: '#faf9f7',
                border: '1px solid #e8e2d9',
                borderRadius: '8px',
                padding: '12px 14px',
                marginBottom: '1rem',
                textTransform: 'none',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                  marginBottom: '8px',
                }}
              >
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    color: '#a67b30',
                  }}
                >
                  {isArabic ? 'اختر العرض' : 'Select Offer'}
                </span>
                <span style={{ fontSize: '0.75rem', color: '#888' }}>
                  {isArabic ? 'لا يمكن الجمع بين العرضين' : 'Offers cannot be combined'}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label={isArabic ? 'اختر العرض' : 'Select offer'}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '10px',
                }}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isBogoChosen}
                  onClick={() => handleOfferChoice(campaign, 'bogo')}
                  style={{
                    textAlign: isArabic ? 'right' : 'left',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: isBogoChosen ? '1.5px solid #a67b30' : '1px solid #e0dbd2',
                    background: isBogoChosen ? '#fffbf4' : '#ffffff',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease, background 0.15s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                  }}
                >
                  <span
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      border: `1px solid ${isBogoChosen ? '#a67b30' : '#d1d5db'}`,
                      background: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {isBogoChosen && (
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: '#a67b30',
                        }}
                      />
                    )}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#222' }}>
                        {bogoLabel}
                      </span>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: isBogoChosen ? '#a67b30' : '#555', whiteSpace: 'nowrap' }}>
                        -{bogoSavings.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#777', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {isBogoChosen && freeItemsSummary
                        ? (isArabic ? `مجاناً: ${freeItemsSummary}` : `Free: ${freeItemsSummary}`)
                        : needsSelection
                          ? (isArabic ? `اختر ${giftsAllowed} بالأسفل` : `Select ${giftsAllowed} free below`)
                          : (isArabic ? `${giftsAllowed} منتج مجاني` : `${giftsAllowed} free item${giftsAllowed > 1 ? 's' : ''}`)}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={isSaleChosen}
                  onClick={() => handleOfferChoice(campaign, 'sale')}
                  style={{
                    textAlign: isArabic ? 'right' : 'left',
                    padding: '10px 12px',
                    borderRadius: '6px',
                    border: isSaleChosen ? '1.5px solid #a67b30' : '1px solid #e0dbd2',
                    background: isSaleChosen ? '#fffbf4' : '#ffffff',
                    cursor: 'pointer',
                    transition: 'border-color 0.15s ease, background 0.15s ease',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    width: '100%',
                  }}
                >
                  <span
                    style={{
                      width: '16px',
                      height: '16px',
                      borderRadius: '50%',
                      border: `1px solid ${isSaleChosen ? '#a67b30' : '#d1d5db'}`,
                      background: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {isSaleChosen && (
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: '#a67b30',
                        }}
                      />
                    )}
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#222' }}>
                        {isArabic ? 'خصم التخفيضات' : 'Sale Discount'}
                      </span>
                      <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: isSaleChosen ? '#a67b30' : '#555', whiteSpace: 'nowrap' }}>
                        -{saleSavings.toFixed(2)} {currencySymbol}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#777', marginTop: '2px' }}>
                      {isArabic ? 'سعر التخفيض على المنتجات' : 'Product sale prices'}
                    </div>
                  </div>
                </button>
              </div>

              {isBogoChosen && needsSelection && renderGiftSelectionSwiper()}
            </div>
          );
        }

        // ─── CASE 2: NO OVERLAPPING SALE — STANDARD BOGO UI ──────────────────
        if (needsSelection) {
          return <div key={campaign}>{renderGiftSelectionSwiper()}</div>;
        } else if (freeProduct) {
          // Auto-selected — show confirmation
          const freeItemsText = freeProductsInCart
            .map((fp) => `${he.decode(fp.product_name || '')}${fp.bogo_free_qty > 1 ? ` (×${fp.bogo_free_qty})` : ''}`)
            .join(', ');
          return (
            <div key={campaign} className="mb-6">
              <h4 className="font-bold mb-4">
                <span
                  className="t-subtitle"
                  style={{
                    color: '#000000',
                    fontSize: '18px',
                    lineHeight: '1.5rem',
                    textAlign: 'center',
                  }}
                >
                  {isArabic
                    ? `🎉 تم تطبيق عرض ${bogoLabel}! مجاناً: ${freeItemsText}`
                    : `🎉 Your ${bogoLabel} offer has been applied! ${freeItemsText} ${freeProductsInCart.length > 1 ? 'are' : 'is'} FREE.`}
                </span>
              </h4>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};

export default BOGOFeature;