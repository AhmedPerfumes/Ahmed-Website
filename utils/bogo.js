"use client";

import { useEffect, useState } from "react";
import {
  authFetch,
  decodeJwtPayload,
  ensureFreshAccessToken,
  getAccessToken,
} from "@/lib/apiClient";
import { useUser } from "@/context/UserContext";

/**
 * Shared, auth-aware, O(1)-indexed BOGO campaign store & evaluation helpers.
 *
 * Unified 2-mode promotion architecture (zero DB schema coupling):
 *  1. Gift-Pool Mode (`isGiftPoolMode === true`, when explicit `free_products` are configured):
 *     Every `buy_quantity` qualifying PAID items unlocks `get_quantity` additional free gift pick(s)
 *     from `free_products` (added to cart as `{ is_gift: true, type: "bogo", campaign }`).
 *  2. In-Cart Deduction Mode (`isGiftPoolMode === false`, when `free_products` is empty):
 *     Customer adds `buy_quantity` qualifying items to cart; `get_quantity` lowest-priced item(s)
 *     already in the cart receive `bogo_free_qty`.
 */

const BADGE_SPAM_BUY_POOL_THRESHOLD = 30;

let cachedScopeKey = null;
let cachedCampaigns = null;
let inflightScopeKey = null;
let inflightPromise = null;

// Track campaigns where the user explicitly chose "Continue without free gift" in this session
const skippedGiftCampaigns = new Set();

export const markBogoCampaignSkipped = (campaignSlug, skipped = true) => {
  if (!campaignSlug) return;
  if (skipped) {
    skippedGiftCampaigns.add(String(campaignSlug));
  } else {
    skippedGiftCampaigns.delete(String(campaignSlug));
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("bogo-skip-changed"));
  }
};

export const isBogoCampaignSkipped = (campaignSlug) =>
  Boolean(campaignSlug && skippedGiftCampaigns.has(String(campaignSlug)));

/**
 * Pre-compiles raw campaign JSON into O(1) Lookup Sets and normalized metadata.
 */
export const normalizeBogoCampaign = (raw) => {
  if (!raw || !raw.campaign) return null;

  const buyProductsArr = Array.isArray(raw.buy_products) ? raw.buy_products : [];
  const rawBuyIds = Array.isArray(raw.buy_product_ids) && raw.buy_product_ids.length > 0
    ? raw.buy_product_ids
    : buyProductsArr.map((p) => p?.product_id).filter((id) => id != null);

  if (rawBuyIds.length === 0) return null;

  const buyProductIdSet = new Set(rawBuyIds.map((id) => String(id)));

  const explicitFreeArr = Array.isArray(raw.free_products) ? raw.free_products : [];
  const isGiftPoolMode =
    raw.has_explicit_free_pool !== undefined
      ? Boolean(raw.has_explicit_free_pool)
      : explicitFreeArr.length > 0;

  const normalizedFreeProducts = explicitFreeArr.map((fp) => ({
    ...fp,
    product_id: fp.product_id,
    original_price: Number(fp.original_price ?? fp.price ?? 0),
    price: 0,
    is_gift: true,
    type: "bogo",
    campaign: raw.campaign,
  }));

  const freeProductIdSet = new Set(
    normalizedFreeProducts.map((fp) => String(fp.product_id))
  );

  const buyQty = Math.max(1, Number(raw.buy_quantity) || 1);
  const getQty = Math.max(1, Number(raw.get_quantity) || 1);

  // When explicit Free Products exist, rule is always customer_select
  const selectionRule = isGiftPoolMode
    ? "customer_select"
    : raw.selection_rule || "least_expensive";

  // Prevent badge clutter across the entire catalog when 30+ products / all categories are selected
  const showBuyCardBadge =
    raw.show_badge_on_buy_cards !== undefined
      ? Boolean(raw.show_badge_on_buy_cards)
      : buyProductIdSet.size <= BADGE_SPAM_BUY_POOL_THRESHOLD;

  return {
    ...raw,
    buy_quantity: buyQty,
    get_quantity: getQty,
    selection_rule: selectionRule,
    isGiftPoolMode,
    showBuyCardBadge,
    buy_products:
      buyProductsArr.length > 0
        ? buyProductsArr
        : rawBuyIds.map((id) => ({ product_id: id })),
    free_products: isGiftPoolMode ? normalizedFreeProducts : buyProductsArr,
    explicitFreeProducts: normalizedFreeProducts,
    buyProductIdSet,
    freeProductIdSet,
  };
};

export const getBogoAuthScopeKey = () => {
  const token = getAccessToken();
  const payload = decodeJwtPayload(token);
  if (payload?.sub) {
    return `customer:${payload.sub}`;
  }
  return "guest";
};

export const clearBogoCampaignCache = () => {
  cachedScopeKey = null;
  cachedCampaigns = null;
  inflightScopeKey = null;
  inflightPromise = null;
};

export const loadBogoCampaigns = async ({ forceRefresh = false } = {}) => {
  await ensureFreshAccessToken();

  const scopeKey = getBogoAuthScopeKey();

  if (!forceRefresh && cachedCampaigns && cachedScopeKey === scopeKey) {
    return cachedCampaigns;
  }

  if (!forceRefresh && inflightPromise && inflightScopeKey === scopeKey) {
    return inflightPromise;
  }

  inflightScopeKey = scopeKey;
  const currentPromise = authFetch("api/bogoProducts", {
    method: "GET",
    cache: "no-store",
  })
    .then((res) => {
      if (!res.ok) throw new Error("Failed to fetch bogoProducts");
      return res.json();
    })
    .then((data) => {
      const list = (data.bogoProducts || [])
        .map(normalizeBogoCampaign)
        .filter(Boolean);

      if (getBogoAuthScopeKey() === scopeKey) {
        cachedScopeKey = scopeKey;
        cachedCampaigns = list;
      }
      return list;
    })
    .catch(() => [])
    .finally(() => {
      if (inflightPromise === currentPromise) {
        inflightPromise = null;
        inflightScopeKey = null;
      }
    });

  inflightPromise = currentPromise;
  return currentPromise;
};

export const useBogoCampaigns = () => {
  const userCtx = useUser();
  const userId = userCtx?.user?.id ?? null;
  const isLoggedIn = Boolean(userCtx?.isLoggedIn);
  const authLoading = Boolean(userCtx?.authLoading);

  const [campaigns, setCampaigns] = useState(() => {
    const scopeKey = getBogoAuthScopeKey();
    return cachedCampaigns && cachedScopeKey === scopeKey ? cachedCampaigns : [];
  });

  useEffect(() => {
    let active = true;

    const syncCampaigns = (forceRefresh = false) => {
      loadBogoCampaigns({ forceRefresh }).then((list) => {
        if (active) setCampaigns(list);
      });
    };

    syncCampaigns(false);

    const handleAuthChange = () => syncCampaigns(true);
    const handleLogout = () => {
      clearBogoCampaignCache();
      skippedGiftCampaigns.clear();
      syncCampaigns(true);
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
  }, [userId, isLoggedIn, authLoading]);

  return campaigns;
};

export const isPreBookItem = (item) =>
  String(item?.collection_name || "")
    .trim()
    .toLowerCase() === "pre book";

/** O(1) check whether a product/cart item qualifies as a paid 'Buy' trigger unit. */
export const doesItemQualifyForBogoBuy = (campaign, item) => {
  if (!campaign || !item || item.is_gift || item.is_gift_card || isPreBookItem(item)) {
    return false;
  }
  const pid = String(item.product_id ?? item.id ?? "");
  if (!pid) return false;
  if (campaign.buyProductIdSet) {
    return campaign.buyProductIdSet.has(pid);
  }
  return Array.isArray(campaign.buy_products)
    ? campaign.buy_products.some((p) => String(p.product_id) === pid)
    : false;
};

/** O(1) check whether a product ID is in a campaign's explicit Free Gift reward pool. */
export const isProductInBogoFreePool = (campaign, productId) => {
  if (!campaign || !productId || !campaign.isGiftPoolMode) return false;
  const pid = String(productId);
  return campaign.freeProductIdSet
    ? campaign.freeProductIdSet.has(pid)
    : false;
};

/**
 * First active campaign that should show a badge on this product card:
 *  - On targeted campaigns (<= 30 buy items), returns `{ campaign, role: 'buy' }`.
 *  - On wide multi-category campaigns (> 30 buy items), suppresses noisy buy badges
 *    and instead highlights eligible Free Gift items (`{ campaign, role: 'free_gift' }`).
 */
export const getBadgeInfoForProduct = (campaigns, productId) => {
  if (!productId || !campaigns?.length) return null;
  const pid = String(productId);

  for (const c of campaigns) {
    if (c.isGiftPoolMode && c.freeProductIdSet?.has(pid)) {
      return { campaign: c, role: "free_gift" };
    }
    if (c.showBuyCardBadge && c.buyProductIdSet?.has(pid)) {
      return { campaign: c, role: "buy" };
    }
  }
  return null;
};

/**
 * Backward-compatible lookup used by PDP / sliders.
 * Respects `showBuyCardBadge` unless `includeWideBuyPool` is explicitly true (e.g. for PDP promo pill).
 */
export const getCampaignForProduct = (
  campaigns,
  productId,
  { includeWideBuyPool = false } = {}
) => {
  if (!productId || !campaigns?.length) return null;
  const pid = String(productId);

  return (
    campaigns.find((c) => {
      if (c.isGiftPoolMode && c.freeProductIdSet?.has(pid)) return true;
      if ((includeWideBuyPool || c.showBuyCardBadge) && c.buyProductIdSet?.has(pid)) {
        return true;
      }
      return false;
    }) || null
  );
};

/**
 * Computes remaining stock available to pick for a BOGO free gift product,
 * accounting for paid units and other gift units of the same SKU already in the cart.
 */
export const getAvailableBogoGiftStock = (
  giftProduct,
  cartProducts = [],
  excludeCampaign = null
) => {
  if (!giftProduct) return 0;

  if (
    giftProduct.is_out_of_stock === true ||
    giftProduct.is_out_of_stock === 1 ||
    String(giftProduct.stock_status || "").toLowerCase() === "out_of_stock"
  ) {
    return 0;
  }

  // Backward-compatible fallback if backend has not sent product_qty yet
  if (giftProduct.product_qty === undefined || giftProduct.product_qty === null) {
    return 99;
  }

  const totalStock = Math.max(0, Number(giftProduct.product_qty) || 0);
  if (totalStock <= 0) return 0;

  const usedInCart = (Array.isArray(cartProducts) ? cartProducts : []).reduce(
    (sum, item) => {
      if (!item || String(item.product_id) !== String(giftProduct.product_id)) {
        return sum;
      }
      if (
        excludeCampaign &&
        item.is_gift &&
        item.type === "bogo" &&
        item.campaign === excludeCampaign
      ) {
        return sum;
      }
      return sum + (Number(item.quantity) || 0);
    },
    0
  );

  return Math.max(0, totalStock - usedInCart);
};

export const isBogoGiftOutOfStock = (
  giftProduct,
  cartProducts = [],
  excludeCampaign = null
) => getAvailableBogoGiftStock(giftProduct, cartProducts, excludeCampaign) <= 0;

/**
 * Detailed progress & gift selection state for every campaign that has qualifying items in cart.
 */
export const getBogoProgress = (campaigns, cartProducts) => {
  if (!campaigns?.length || !cartProducts?.length) return [];

  // Pre-book carts cannot mix regular promotional gifts
  if (cartProducts.some(isPreBookItem)) return [];

  return campaigns
    .map((campaign) => {
      const buy = Number(campaign.buy_quantity) || 1;
      const get = Number(campaign.get_quantity) || 1;
      const isGiftPoolMode = Boolean(campaign.isGiftPoolMode);

      const qty = cartProducts.reduce((sum, item) => {
        return doesItemQualifyForBogoBuy(campaign, item)
          ? sum + (Number(item.quantity) || 0)
          : sum;
      }, 0);

      const selectedGiftItems = cartProducts.filter(
        (item) =>
          item?.is_gift &&
          item?.type === "bogo" &&
          item?.campaign === campaign.campaign
      );

      const selectedGiftQty = selectedGiftItems.reduce(
        (sum, item) => sum + (Number(item.quantity) || 0),
        0
      );

      if (qty === 0 && selectedGiftQty === 0) return null;

      const sets = Math.floor(qty / buy);
      const unlocked = sets > 0;
      const freeQty = sets * get;
      const remainder = qty % buy;
      const nextTierNeeded = buy - remainder;

      // In Gift-Pool mode (Buy 2 -> Pick 1 Free), customer buys `buy` (2) paid items.
      // In legacy In-Cart Deduction mode (put 4 in cart -> 1 becomes free), display is "Buy 3 Get 1 Free".
      const displayBuyQty = isGiftPoolMode ? buy : Math.max(1, buy - get);

      return {
        campaign: campaign.campaign,
        campaignObj: campaign,
        name: campaign.name || "",
        isGiftPoolMode,
        buy,
        displayBuyQty,
        get,
        qty,
        sets,
        unlocked,
        freeQty,
        selectedGiftQty,
        selectedGiftItems,
        remainingToPick: isGiftPoolMode ? Math.max(0, freeQty - selectedGiftQty) : 0,
        needed: unlocked ? 0 : buy - qty,
        nextTierNeeded,
        percent: unlocked ? 100 : Math.min(100, (remainder / buy) * 100),
      };
    })
    .filter(Boolean);
};
