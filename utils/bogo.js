"use client";

import { useEffect, useState } from "react";
import {
  apiClient,
  getAccessToken,
  getRefreshToken,
  silentRefresh,
} from "@/lib/apiClient";
import { useUser } from "@/context/UserContext";

/**
 * Shared, auth-aware cached access to the active Buy X Get Y campaigns.
 *
 * Uses `apiClient` so logged-in customers (and OTP-verified checkout sessions)
 * automatically send `Authorization: Bearer <JWT>`, allowing the backend
 * Testing Gate to return customer-restricted test promotions exclusively to
 * authorized Customer IDs while hiding them from public visitors.
 */

let cachedScopeKey = null;
let cachedCampaigns = null;
let inflightScopeKey = null;
let inflightPromise = null;

const decodeJwtPayload = (token) => {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
};

const isTokenMissingOrExpiring = (token, bufferSeconds = 30) => {
  const payload = decodeJwtPayload(token);
  if (!payload || !payload.exp) return true;
  const nowSec = Math.floor(Date.now() / 1000);
  return payload.exp <= nowSec + bufferSeconds;
};

/**
 * Computes a cache key representing the current viewer identity ('guest' or 'customer:<id>').
 */
export const getBogoAuthScopeKey = () => {
  const token = getAccessToken();
  const payload = decodeJwtPayload(token);
  if (payload?.sub) {
    return `customer:${payload.sub}`;
  }
  return "guest";
};

/**
 * Ensures a persisted logged-in session restores its in-memory JWT before fetching BOGO rules,
 * preventing a wasted unauthenticated guest fetch on hard page reloads.
 */
const ensureFreshTokenIfLoggedIn = async () => {
  if (typeof window === "undefined") return;
  const currentToken = getAccessToken();
  if (!isTokenMissingOrExpiring(currentToken)) return;

  const hasStoredSession =
    Boolean(localStorage.getItem("user")) && Boolean(getRefreshToken());
  if (hasStoredSession) {
    try {
      await silentRefresh();
    } catch {
      // Fall back to guest fetch cleanly
    }
  }
};

export const clearBogoCampaignCache = () => {
  cachedScopeKey = null;
  cachedCampaigns = null;
  inflightScopeKey = null;
  inflightPromise = null;
};

export const loadBogoCampaigns = async ({ forceRefresh = false } = {}) => {
  await ensureFreshTokenIfLoggedIn();

  const scopeKey = getBogoAuthScopeKey();

  if (!forceRefresh && cachedCampaigns && cachedScopeKey === scopeKey) {
    return cachedCampaigns;
  }

  if (!forceRefresh && inflightPromise && inflightScopeKey === scopeKey) {
    return inflightPromise;
  }

  inflightScopeKey = scopeKey;
  const currentPromise = apiClient("api/bogoProducts", {
    method: "GET",
    cache: "no-store",
  })
    .then((res) => {
      if (!res.ok) throw new Error("Failed to fetch bogoProducts");
      return res.json();
    })
    .then((data) => {
      const list = (data.bogoProducts || []).filter(
        (promo) => promo.campaign && Array.isArray(promo.buy_products)
      );
      // Only commit cache if auth scope did not change mid-request
      if (getBogoAuthScopeKey() === scopeKey) {
        cachedScopeKey = scopeKey;
        cachedCampaigns = list;
      }
      return list;
    })
    .catch(() => {
      // Don't cache failures, so a later mount can retry
      return [];
    })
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

    const handleAuthChange = () => {
      syncCampaigns(true);
    };

    const handleLogout = () => {
      clearBogoCampaignCache();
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

const sameId = (a, b) => String(a) === String(b);

/** First active campaign whose "buy" list contains this product. */
export const getCampaignForProduct = (campaigns, productId) => {
  if (!productId || !campaigns?.length) return null;
  return (
    campaigns.find((c) =>
      c.buy_products.some((p) => sameId(p.product_id, productId))
    ) || null
  );
};

/**
 * Progress for every campaign that has at least one product in the cart.
 * Mirrors the unlock rule in BogoFeature.jsx: free items are granted for every
 * `buy_quantity` qualifying units in the cart (gift items are not counted).
 */
export const getBogoProgress = (campaigns, cartProducts) => {
  if (!campaigns?.length || !cartProducts?.length) return [];

  return campaigns
    .map((campaign) => {
      const buy = Number(campaign.buy_quantity) || 1;
      const get = Number(campaign.get_quantity) || 1;

      const qty = cartProducts.reduce((sum, item) => {
        if (item.is_gift) return sum;
        const qualifies = campaign.buy_products.some((p) =>
          sameId(p.product_id, item.product_id)
        );
        return qualifies ? sum + (Number(item.quantity) || 0) : sum;
      }, 0);

      if (qty === 0) return null;

      const sets = Math.floor(qty / buy);
      const unlocked = sets > 0;
      const remainder = qty % buy;

      return {
        campaign: campaign.campaign,
        buy,
        get,
        qty,
        unlocked,
        freeQty: sets * get,
        needed: unlocked ? 0 : buy - qty,
        percent: unlocked ? 100 : Math.min(100, (remainder / buy) * 100),
      };
    })
    .filter(Boolean);
};
