"use client";

import { allProducts } from "@/data/products";
import React, { createContext, useContext, useReducer, useEffect, useState, useRef } from "react";
import { useMenu } from './MenuContext';
import toast from "react-hot-toast";
import { useTranslations } from "next-intl";
import { openCart } from "@/utlis/openCart";
import { authFetch } from "@/lib/apiClient";
import Image from "next/image";
import he from "he";
import { removeSpecialCharactersAndAmp } from "@/utils/shop";
// import { bogoProducts } from "@/components/BogoFeature";

const dataContext = createContext();
export const useContextElement = () => useContext(dataContext);

const CART_TZ_OFFSET_HOURS = 4; // UAE (UTC+4)

const getRegionalCartTimestamp = () => {
  const nowUtc = new Date();
  const regionalTime = new Date(nowUtc.getTime() + CART_TZ_OFFSET_HOURS * 60 * 60 * 1000);
  return regionalTime.toISOString().slice(0, 19).replace("T", " ");
};

const getCartItemMatchKey = (item) =>
  `${item?.product_id ?? ""}::${Boolean(item?.is_gift)}::${Boolean(item?.is_gift_card)}::${item?.campaign ?? ""}::${item?.type ?? ""}`;

const buildCartQtySnapshot = (products = []) =>
  (Array.isArray(products) ? products : []).map((item) => ({
    uniqueKey: item?.unique_key ?? null,
    matchKey: getCartItemMatchKey(item),
    quantity: Number(item?.quantity || 0),
    added_at: item?.added_at ?? null,
  }));

const stampCartProducts = (nextProducts = [], prevSnapshot = []) => {
  if (!Array.isArray(nextProducts)) return [];
  const snapshot = Array.isArray(prevSnapshot) ? prevSnapshot : [];
  const usedIndices = new Set();
  const nowTimestamp = getRegionalCartTimestamp();

  return nextProducts.map((item) => {
    if (!item || typeof item !== "object") return item;

    let matchIdx = -1;
    if (item.unique_key != null) {
      matchIdx = snapshot.findIndex(
        (entry, idx) => !usedIndices.has(idx) && entry.uniqueKey === item.unique_key
      );
    }
    if (matchIdx === -1) {
      const targetKey = getCartItemMatchKey(item);
      matchIdx = snapshot.findIndex(
        (entry, idx) => !usedIndices.has(idx) && entry.matchKey === targetKey
      );
    }

    if (matchIdx === -1) {
      return { ...item, added_at: nowTimestamp };
    }

    usedIndices.add(matchIdx);
    const prevEntry = snapshot[matchIdx];
    const nextQty = Number(item?.quantity || 0);

    if (nextQty !== prevEntry.quantity) {
      return { ...item, added_at: nowTimestamp };
    }

    const preservedAddedAt = item.added_at ?? prevEntry.added_at;
    if (!preservedAddedAt || item.added_at === preservedAddedAt) {
      return item;
    }
    return { ...item, added_at: preservedAddedAt };
  });
};

const cartReducer = (state, action) => {
  switch (action.type) {
    case 'ADD_PRODUCT': {
      // const existingProduct = state.products.find(
      //   (p) =>
      //     p.product_id === action.payload.product_id &&
      //     p.campaign === action.payload.campaign
      // );
      const existingProduct = state.products.find((p) => {
        // 🚨 DO NOT merge gift cards
        if (action.payload.is_gift_card) return false;

        return (
          p.product_id === action.payload.product_id &&
          p.campaign === action.payload.campaign &&
          Boolean(p.is_gift) === Boolean(action.payload.is_gift)
        );
      });

      let updatedProducts;

      if (existingProduct) {
        updatedProducts = state.products.map((p) =>
          p.product_id === action.payload.product_id &&
            p.campaign === action.payload.campaign &&
            Boolean(p.is_gift) === Boolean(action.payload.is_gift)
            ? { ...p, quantity: (p.quantity || 0) + (action.payload.quantity || 1) }
            : p
        );

        const stampedProducts = stampCartProducts(updatedProducts, state.qtySnapshot);
        return {
          ...state,
          products: stampedProducts,
          qtySnapshot: buildCartQtySnapshot(stampedProducts),
          isProcessing: false,
          toastMeta: action.meta?.toast || null,
        };
      }

      updatedProducts = [
        ...state.products,
        { ...action.payload, quantity: action.payload.quantity || 1 },
      ];

      const stampedProducts = stampCartProducts(updatedProducts, state.qtySnapshot);
      return {
        ...state,
        products: stampedProducts,
        qtySnapshot: buildCartQtySnapshot(stampedProducts),
        isProcessing: false,
        toastMeta: action.meta?.toast || null,
      };
    }
    case 'REMOVE_GIFT': {
      const filteredProducts = state.products.filter((p) => {
        if (!p.is_gift) return true;
        // If no specific parameters passed, remove all gifts
        if (
          !action.payload?.productId &&
          !action.payload?.campaign &&
          !action.payload?.giftType
        ) {
          return false;
        }
        // If parameters passed, remove matching gift
        const matchId = action.payload.productId
          ? String(p.product_id) === String(action.payload.productId)
          : true;
        const matchCampaign = action.payload.campaign
          ? p.campaign === action.payload.campaign
          : true;
        const matchType = action.payload.giftType
          ? action.payload.giftType === "foc"
            ? p.type !== "bogo"
            : p.type === action.payload.giftType
          : true;
        return !(matchId && matchCampaign && matchType);
      });
      return {
        ...state,
        products: filteredProducts,
        qtySnapshot: buildCartQtySnapshot(filteredProducts),
        isProcessing: false,
      };
    }
    case 'REMOVE_PRODUCT': {
      const filteredProducts = state.products.filter((p) =>
        p.unique_key
          ? p.unique_key !== action.payload.uniqueKey
          : (p.product_id !== action.payload.productId || Boolean(p.is_gift))
      );
      return {
        ...state,
        products: filteredProducts,
        qtySnapshot: buildCartQtySnapshot(filteredProducts),
        isProcessing: false,
      };
    }
    case 'HYDRATE_PRODUCTS': {
      const hydratedProducts = Array.isArray(action.payload) ? action.payload : [];
      return {
        ...state,
        products: hydratedProducts,
        qtySnapshot: buildCartQtySnapshot(hydratedProducts),
        isProcessing: false,
      };
    }
    case 'SET_PRODUCTS':
    case 'UPDATE_CART': {
      // Ensure payload is an array
      const newProducts = Array.isArray(action.payload) ? action.payload : [];
      const stampedProducts = stampCartProducts(newProducts, state.qtySnapshot);
      return {
        ...state,
        products: stampedProducts,
        qtySnapshot: buildCartQtySnapshot(stampedProducts),
        isProcessing: false,
      };
    }
    case 'SET_PROCESSING':
      return { ...state, isProcessing: action.payload };
    default:
      return state;
  }
};

export default function Context({ children }) {
  const t = useTranslations();
  const [state, dispatch] = useReducer(cartReducer, {
    products: [], // Ensure initial state is an array
    qtySnapshot: [],
    isProcessing: false,
  });
  const [wishList, setWishList] = useState([]);
  const [quickViewItem, setQuickViewItem] = useState(allProducts[0]);
  const [totalPrice, setTotalPrice] = useState(0);
  const [freeShippingFlag, setFreeShippingFlag] = useState(false);
  const [orderDetails, setOrderDetails] = useState({});
  const [couponDataContext, setCouponDataContext] = useState(null);

  // Toast state
  const [toastData, setToastData] = useState(null); // {name, image}
  const [showToast, setShowToast] = useState(false);

  const [promotionsContext, setPromotionsContext] = useState([]);

  const { shippingServiceCharges } = useMenu();

  useEffect(() => {
    try {
      const items = JSON.parse(localStorage.getItem("cartList"));
      if (Array.isArray(items)) {
        // console.log('Loading cart from localStorage:', items);
        dispatch({ type: 'HYDRATE_PRODUCTS', payload: items });
      } else {
        // console.log('No valid cart in localStorage, setting empty array');
        dispatch({ type: 'HYDRATE_PRODUCTS', payload: [] });
      }
    } catch (error) {
      // console.error('Error parsing cartList from localStorage:', error);
      dispatch({ type: 'HYDRATE_PRODUCTS', payload: [] });
    }
  }, []);

  useEffect(() => {
    // console.log('Saving cartProducts to localStorage:', state.products);
    localStorage.setItem("cartList", JSON.stringify(state.products));
  }, [state.products]);

  const latestProductsForAuthSyncRef = useRef(state.products);
  useEffect(() => {
    latestProductsForAuthSyncRef.current = state.products;
  }, [state.products]);

  // Re-sync live product discounts in cart when auth token changes (applies/removes customer-gated test discounts immediately on login/logout)
  useEffect(() => {
    const syncCartLiveDiscounts = async () => {
      const currentItems = latestProductsForAuthSyncRef.current;
      if (!Array.isArray(currentItems) || currentItems.length === 0) return;

      const productIds = Array.from(
        new Set(
          currentItems
            .filter((item) => item && !item.is_gift && !item.is_gift_card && item.product_id)
            .map((item) => item.product_id)
        )
      );
      if (productIds.length === 0) return;

      try {
        const res = await authFetch("api/products/live-status", {
          method: "POST",
          body: JSON.stringify({ product_ids: productIds }),
          cache: "no-store",
        });
        if (!res.ok) return;
        const liveData = await res.json();
        if (!Array.isArray(liveData)) return;

        const liveMap = new Map(liveData.map((row) => [String(row.product_id), row]));
        const snapshot = latestProductsForAuthSyncRef.current;
        let changed = false;

        const nextCart = snapshot.map((item) => {
          if (!item || item.is_gift || item.is_gift_card) return item;
          const live = liveMap.get(String(item.product_id));
          if (!live) return item;

          const nextDiscount = live.discount ?? null;
          // If BOGO is currently suppressing discount on this line, update _original_discount instead
          if (item.bogo_campaign && item.discount === null && "_original_discount" in item) {
            if (JSON.stringify(item._original_discount ?? null) !== JSON.stringify(nextDiscount)) {
              changed = true;
              return { ...item, _original_discount: nextDiscount };
            }
            return item;
          }

          if (JSON.stringify(item.discount ?? null) !== JSON.stringify(nextDiscount)) {
            changed = true;
            return { ...item, discount: nextDiscount };
          }
          return item;
        });

        if (changed) {
          dispatch({ type: "SET_PRODUCTS", payload: nextCart });
        }
      } catch {
        // Ignore transient network errors
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("auth-token-changed", syncCartLiveDiscounts);
      window.addEventListener("user-logged-out", syncCartLiveDiscounts);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("auth-token-changed", syncCartLiveDiscounts);
        window.removeEventListener("user-logged-out", syncCartLiveDiscounts);
      }
    };
  }, []);

  useEffect(() => {
    try {
      const items = JSON.parse(localStorage.getItem("wishlist")) || [];
      if (Array.isArray(items)) {
        setWishList(items);
      }
    } catch (error) {
      // console.error('Error parsing wishlist from localStorage:', error);
      setWishList([]);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("wishlist", JSON.stringify(wishList));
  }, [wishList]);

  useEffect(() => {
    const currentUTC = new Date();
    const currentGST = new Date(currentUTC.getTime() + 4 * 60 * 60 * 1000);
    const current_date_time = currentGST.toISOString().slice(0, 19).replace("T", " ");
    const codeLower = couponDataContext?.code?.toLowerCase();
    const isCustomerCoupon = couponDataContext && !Array.isArray(couponDataContext) && couponDataContext.type === "customer";
    const subtotal = state.products.reduce((accumuLator, product) => {
      // 🚨 NEVER apply discounts/coupons on gift cards
      if (product?.is_gift_card) {
        const qty = Number(product?.quantity || 0);
        const basePrice = Number(product?.price || 0);
        return accumuLator + qty * basePrice;
      }
      // Ensure numbers
      const qty = Number(product?.quantity || 0);
      const bogoFreeQty = Number(product?.bogo_free_qty || 0);
      const paidQty = Math.max(0, qty - bogoFreeQty); // BOGO free units don't get charged
      const basePrice = Number(product?.price || 0);
      // Skip free gifts entirely (FOC, etc.)
      if (product?.is_gift) return accumuLator;

      // If all units are free via BOGO, skip
      if (paidQty <= 0) return accumuLator;

      if (product?.discount) {
        let discounted = basePrice;
        if (
          new Date(current_date_time) >= new Date(product.discount.start_date) &&
          new Date(current_date_time) <= new Date(product.discount.end_date)
        ) {
          if (product.discount.discount_type === 'percent') {
            discounted = basePrice - (basePrice * Number(product.discount.value || 0)) / 100;
          } else if (product.discount.discount_type === 'amount') {
            discounted = Number(product.discount.final_price || 0);
          }
          return accumuLator + paidQty * Number(discounted.toFixed(2));
        }
      }

      // 3) Coupon discount (either product-level coupon flag or active coupon context)
      const hasProductCoupon = Boolean(product?.is_coupon);
      const isActivelyClaimingBogo =
        Boolean(product?.bogo_campaign) ||
        state.products.some(
          (g) =>
            g?.is_gift &&
            g?.type === "bogo" &&
            promotionsContext.some(
              (promo) =>
                promo.campaign === g.campaign &&
                (promo.buyProductIdSet
                  ? promo.buyProductIdSet.has(String(product.product_id))
                  : promo.buy_products?.some(
                      (item) => String(item.product_id) === String(product.product_id)
                    ))
            )
        );
      const isContextCouponActive = Boolean(
        isCustomerCoupon &&
        !product.discount &&
        !isActivelyClaimingBogo
      );

      if (hasProductCoupon || isContextCouponActive) {
        const rawType = (product?.coupon_type || couponDataContext?.coupon_type || "percent").toString().toLowerCase();
        const value = Number(product?.value ?? couponDataContext?.value ?? 0);
        let discounted = basePrice;

        if (rawType === "percent" || rawType === "p" || rawType === "percentage") {
          discounted = basePrice - (basePrice * value) / 100;
        } else if (rawType === "amount" || rawType === "a") {
          discounted = Math.max(0, basePrice - value);
        }

        return accumuLator + paidQty * Number(discounted.toFixed(2));
      }

      // 5) Default
      return accumuLator + paidQty * basePrice;
    }, 0);

    setTotalPrice(subtotal);

    const freeShippingThreshold = shippingServiceCharges?.[3]?.price ?? 400;
    setFreeShippingFlag(Number(subtotal.toFixed(2)) >= freeShippingThreshold);
  }, [state.products, couponDataContext, shippingServiceCharges, promotionsContext]);

  // useEffect(() => {
  // if (state.toastMeta) {
  //   setToastData(state.toastMeta);
  //   setShowToast(true);
  //   setTimeout(() => setShowToast(false), 4000);
  // }
  // }, [state.toastMeta]);

  // helper to build toast image
  const buildToastImageUrl = (product) => {
    const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/?$/, "/");

    if (product?.image) {
      if (/^https?:\/\//i.test(product.image)) return product.image;
      return `${base}storage/${product.image.replace(/^\/+/, "")}`;
    }

    if (Array.isArray(product?.images) && product.images.length) {
      const first = product.images[0];
      if (/^https?:\/\//i.test(first)) return first;
      return `${base}storage/${String(first).replace(/^\/+/, "")}`;
    }

    if (typeof product?.images === "string" && product.images.trim()) {
      try {
        const arr = JSON.parse(product.images);
        if (Array.isArray(arr) && arr.length) {
          const first = arr[0];
          if (/^https?:\/\//i.test(first)) return first;
          return `${base}storage/${String(first).replace(/^\/+/, "")}`;
        }
      } catch { }
    }

    return "/placeholder.png";
  };

  const triggerToast = ({
    product = null,
    name = "",
    image = "",
    message = "",
    type = "success",
    duration = 3000
  }) => {
    const rawTitle = name || product?.product_name || product?.name || product?.title || "";
    const title = removeSpecialCharactersAndAmp(rawTitle);
    const img = (image && image !== "/placeholder.png")
      ? image
      : (product ? buildToastImageUrl(product) : "/assets/images/placeholder.png");

    toast.custom((toastObj) => (
      <div
        className={`custom-cart-toast ${toastObj.visible ? 'animate-enter' : 'animate-leave'} ${type}`}
        onClick={() => toast.dismiss(toastObj.id)}
      >
        <img
          src={img}
          alt={title || "Notification"}
          className="toast-image"
          onError={(e) => {
            e.target.src = "/assets/images/placeholder.png";
          }}
        />
        <div className="toast-details">
          {title && <p className="toast-title">{title}</p>}
          {message && <p className="toast-msg">{message}</p>}
        </div>
        <button
          className="close-toast"
          onClick={(e) => {
            e.stopPropagation();
            toast.dismiss(toastObj.id);
          }}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    ), {
      duration,
      position: 'bottom-right',
    });
  };

  // const addProductToCart = (product) => {
  //   if (state.isProcessing) {
  //     // console.log('Skipping addProductToCart: processing in progress');
  //     return;
  //   }
  //   // console.log('addProductToCart:', product);
  //   const newProductCollection = product?.collection_name?.toLowerCase();
  //   const cartProducts = state.products;

  //   // Detect if cart already has a pre-book item
  //   const hasPreBook = cartProducts.some(
  //     (p) => p.collection_name?.toLowerCase() === 'pre book'
  //   );

  //   // Detect if cart already has ANY non–pre-book item
  //   const hasRegular = cartProducts.some(
  //     (p) => p.collection_name?.toLowerCase() !== 'pre book'
  //   );

  //   // --- RESTRICTION LOGIC ---
  //   if (newProductCollection === 'pre book' && hasRegular) {
  //     // Trying to add 'pre book' but cart has normal items
  //     // alert("You cannot mix Pre Book items with other products.");
  //     triggerToast({
  //       name: "Cart Restriction",
  //       message: "You cannot mix Pre Book items with other products.",
  //       image: "/assets/images/danger.png",
  //       type: "error",
  //       showButton: false
  //     });
  //     return;
  //   }

  //   if (newProductCollection !== 'pre book' && hasPreBook) {
  //     // Trying to add regular product but cart has pre-book items
  //     // alert("You cannot add other items with a Pre Book product.");
  //     triggerToast({
  //       name: "Cart Restriction",
  //       message: "You cannot add other items with a Pre Book product.",
  //       image: "/assets/images/danger.png",
  //       type: "error",
  //       showButton: false
  //     });
  //     return;
  //   }
  //   dispatch({ type: 'SET_PROCESSING', payload: true });
  //   dispatch({
  //     type: 'ADD_PRODUCT',
  //     payload: product,
  //     meta: {
  //       toast: {
  //         name: product?.product_name,
  //         image: buildToastImageUrl(product),
  //         message: "Added to your cart",
  //       },
  //     },
  //   });
  //   // document.getElementById("cartDrawerOverlay")?.classList.add("page-overlay_visible");
  //   // document.getElementById("cartDrawer")?.classList.add("aside_visible");
  // };

  const addProductToCart = (productOrId) => {
    if (state.isProcessing) return;

    let product = typeof productOrId === 'object' ? productOrId : allProducts.find(p => p.id === productOrId || p.product_id === productOrId);
    if (!product) return;

    const newProductCollection = product?.collection_name?.toLowerCase();
    const cartProducts = [...state.products];

    // Detect if cart already has a pre-book item
    const hasPreBook = cartProducts.some(
      (p) => p.collection_name?.toLowerCase() === 'pre book'
    );

    // Detect if cart already has ANY non–pre-book item
    const hasRegular = cartProducts.some(
      (p) => p.collection_name?.toLowerCase() !== 'pre book'
    );

    // --- RESTRICTION LOGIC ---
    if (newProductCollection === 'pre book' && hasRegular) {
      triggerToast({
        name: "Cart Restriction",
        message: "You cannot mix Pre Book items with other products.",
        image: "/assets/images/danger.png",
        type: "error",
        showButton: false
      });
      return;
    }

    if (newProductCollection !== 'pre book' && hasPreBook) {
      triggerToast({
        name: "Cart Restriction",
        message: "You cannot add other items with a Pre Book product.",
        image: "/assets/images/danger.png",
        type: "error",
        showButton: false
      });
      return;
    }

    // --- DYNAMIC MAX QUANTITY LOGIC ---
    const MAX_LIMIT = product.is_gift
      ? 999
      : (product.is_gift_card
        ? 10 // or any safe cap
        : (product.maximum_order_quantity && product.maximum_order_quantity > 0
          ? product.maximum_order_quantity
          : (product.product_qty ?? 999)));

    const existingItemIndex = cartProducts.findIndex((p) => {
      // 🚨 Gift cards should NEVER merge
      if (product.is_gift_card) return false;

      return (
        p.product_id === product.product_id &&
        Boolean(p.is_gift) === Boolean(product.is_gift)
      );
    });


    if (existingItemIndex !== -1 && !product.is_gift) {
      const currentQty = cartProducts[existingItemIndex].quantity || 1;

      if (currentQty >= MAX_LIMIT) {
        triggerToast({
          product,
          name: removeSpecialCharactersAndAmp(product.product_name),
          message: `You cannot add more than ${MAX_LIMIT} of ${removeSpecialCharactersAndAmp(product.product_name)}.`,
          type: "error",
        });
        return;
      }

      // Increase quantity but do not exceed 6
      cartProducts[existingItemIndex].quantity = Math.min(currentQty + 1, MAX_LIMIT);
      dispatch({ type: 'UPDATE_CART', payload: cartProducts });
      return;
    }

    // New product, set initial quantity = 1
    product.quantity = product.quantity || 1;

    // Ensure first quantity does not exceed MAX_LIMIT (just in case stock = 0)
    if (!product.is_gift && product.quantity > MAX_LIMIT) {
      triggerToast({
        product,
        name: removeSpecialCharactersAndAmp(product.product_name),
        message: `You cannot add more than ${MAX_LIMIT} of ${removeSpecialCharactersAndAmp(product.product_name)}.`,
        type: "error",
      });
      return;
    }

    dispatch({ type: 'SET_PROCESSING', payload: true });
    dispatch({
      type: 'ADD_PRODUCT',
      payload: product
    });

    // ---- GA4 add_to_cart (TikTok listener auto-maps to ttq AddToCart) ----
    // ---- Meta (Facebook) Pixel AddToCart (explicit — autoConfig is disabled) ----
    try {
      if (!product.is_gift) {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: "add_to_cart",
          ecommerce: {
            currency: "AED",
            value: parseFloat((product.price || 0) * (product.quantity || 1)),
            items: [{
              item_id: product.product_id?.toString(),
              item_name: product.product_name,
              price: parseFloat(product.price || 0),
              quantity: product.quantity || 1,
              item_category: product.category_name || "",
            }],
          },
        });

        // Explicit Meta Pixel AddToCart (needed because autoConfig is disabled)
        if (typeof window.fbq === "function") {
          window.fbq("track", "AddToCart", {
            content_ids: [product.product_id?.toString()],
            content_name: product.product_name,
            content_type: "product",
            value: parseFloat((product.price || 0) * (product.quantity || 1)),
            currency: "AED",
          });
        }
      }
    } catch (e) { /* tracking errors must never break cart */ }

    const imageUrl = buildToastImageUrl(product);

    toast.custom((toastObj) => (
      <div
        className={`custom-cart-toast ${toastObj.visible ? 'animate-enter' : 'animate-leave'}`}
        onClick={() => toast.dismiss(toastObj.id)}
      >
        <Image width={50} height={50} src={imageUrl} alt={removeSpecialCharactersAndAmp(product.product_name)} className="toast-image" />
        <div className="toast-details">
          <p className="toast-title">{removeSpecialCharactersAndAmp(product.product_name)}</p>
          <div className="toast-actions">
            <button
              className="view-cart-btn"
              onClick={(e) => {
                e.stopPropagation();
                document.getElementById("cartDrawerOverlay")?.classList.add("page-overlay_visible");
                document.getElementById("cartDrawer")?.classList.add("aside_visible");
                toast.dismiss(toastObj.id);
              }}
            >
              {t("View Cart")}
            </button>
          </div>
        </div>
        <button
          className="close-toast"
          onClick={(e) => {
            e.stopPropagation();
            toast.dismiss(toastObj.id);
          }}
          aria-label="Close"
        >
          ×
        </button>
      </div>
    ), {
      duration: 3000,
      position: 'bottom-right',
    });
  };

  const removeGiftFromCart = (productId = null, campaign = null, giftType = null) => {
    // Only block specific gift removal if processing, allow full cleanup calls
    if (state.isProcessing && (productId || campaign)) {
      return;
    }
    dispatch({ type: 'SET_PROCESSING', payload: true });
    dispatch({ type: 'REMOVE_GIFT', payload: { productId, campaign, giftType } });
  };

  const removeProduct = (productId, uniqueKey = null) => {
    if (state.isProcessing) return;

    dispatch({ type: 'SET_PROCESSING', payload: true });

    dispatch({
      type: 'REMOVE_PRODUCT',
      payload: { productId, uniqueKey },
    });
  };

  const setCartProducts = (productsOrFn) => {
    let newProducts = [];
    const oldProducts = [...state.products];

    if (typeof productsOrFn === 'function') {
      // Functional update
      newProducts = productsOrFn(oldProducts);
    } else {
      // Direct array update
      newProducts = productsOrFn;
    }

    // Validate
    if (!Array.isArray(newProducts)) return;

    // --- RESTRICTION LOGIC ---
    const hasPreBook = newProducts.some(
      (p) => p?.collection_name?.toLowerCase() === 'pre book'
    );

    const hasRegular = newProducts.some(
      (p) => p?.collection_name?.toLowerCase() !== 'pre book'
    );

    // ❌ If mixing pre book + regular → reject update
    if (hasPreBook && hasRegular) {
      triggerToast({
        name: "Cart Restriction",
        message: "You cannot mix Pre Book products with other items in the cart.",
        image: "/assets/images/danger.png",
        type: "error"
      });
      return; // Don't update cart
    }

    // --- DETECT NEW ITEM FOR TOAST ---
    if (newProducts.length === oldProducts.length + 1) {
      const addedItem = newProducts[newProducts.length - 1];
      if (addedItem && !addedItem.is_gift) {
        const imageUrl = buildToastImageUrl(addedItem);
        const productName = addedItem.product_name || addedItem.title || "Product";

        toast.custom((toastObj) => (
          <div
            className={`custom-cart-toast ${toastObj.visible ? 'animate-enter' : 'animate-leave'}`}
            onClick={() => toast.dismiss(toastObj.id)}
          >
            <img src={imageUrl} alt={productName} className="toast-image" />
            <div className="toast-details">
              <p className="toast-title">{productName}</p>
              <div className="toast-actions">
                <button
                  className="view-cart-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    document.getElementById("cartDrawerOverlay")?.classList.add("page-overlay_visible");
                    document.getElementById("cartDrawer")?.classList.add("aside_visible");
                    toast.dismiss(toastObj.id);
                  }}
                >
                  {t("View Cart")}
                </button>
              </div>
            </div>
            <button
              className="close-toast"
              onClick={(e) => {
                e.stopPropagation();
                toast.dismiss(toastObj.id);
              }}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        ), {
          duration: 3000,
          position: 'bottom-right',
        });
      }
    }

    // --- IF VALID, UPDATE ---
    dispatch({ type: 'SET_PRODUCTS', payload: newProducts });
  };

  const addProductToQuickView = (product) => {
    setQuickViewItem(product);
  };

  const isAddedToCartProducts = (id) => {
    return state.products.some((elm) => elm.product_id === id && !elm.is_gift);
  };

  const toggleWishlist = (id) => {
    setWishList((prev) => prev.includes(id) ? prev.filter((elm) => elm !== id) : [...prev, id]);
  };

  const isAddedtoWishlist = (id) => {
    return wishList.includes(id);
  };

  const hasPreBookItem = state.products.some(
    (p) => p.collection_name?.toLowerCase() === "pre book"
  );

  const contextElement = {
    cartProducts: state.products,
    setCartProducts,
    totalPrice,
    addProductToCart,
    removeProduct, // New function for removing non-gift products
    isAddedToCartProducts,
    toggleWishlist,
    isAddedtoWishlist,
    quickViewItem,
    wishList,
    setQuickViewItem,
    addProductToQuickView,
    freeShippingFlag,
    setOrderDetails,
    orderDetails,
    couponDataContext,
    setCouponDataContext,
    removeGiftFromCart,
    promotionsContext,
    setPromotionsContext,
    hasPreBookItem,
    triggerToast,
  };

  return (
    <dataContext.Provider value={contextElement}>
      {children}
    </dataContext.Provider>
  );
}
