"use client";

import { useContextElement } from "@/context/Context";
import { useUser } from "@/context/UserContext";
import { useMenu } from "@/context/MenuContext";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import he from "he";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import Pagination1 from "../common/Pagination1";
import FreeGiftFeature from "@/components/FreeGiftFeature";
import BogoFeature from "@/components/BogoFeature";
import BogoProgress from "@/components/common/BogoProgress";
import { toast } from "react-toastify";
import TamaraWidget from "@/components/TamaraWidget";
import CompleteOrderSlider from "@/components/singleProduct/New/CompleteOrderSlider";
import Privacy from "@/components/otherPages/Privacy";
import Terms from "@/components/otherPages/Terms";
import {
  setAccessToken,
  getAccessToken,
  clearAccessToken,
  apiClient,
} from "@/lib/apiClient";
import {
  sendOtpRequest,
  verifyOtpRequest,
  getOtpSentChannelLabel,
} from "@/lib/otpClient";
import { openModalUserlogin } from "@/utlis/aside";
import styles from "./Checkout.module.css";

const EMIRATES_LIST = [
  "Abu Dhabi",
  "Ajman",
  "Al Ain",
  "Dubai",
  "Fujairah",
  "Ras Al Khaymah",
  "Sharjah",
  "Umm Al Quwain",
];

const TABBY_COOLDOWN_KEY = "ahmed_tabby_cooldown_until";
const TABBY_COOLDOWN_MS = 10 * 60 * 1000;
const COD_AUTO_CONFIRM_SECONDS = 8;

const formatTabbyCountdown = (totalSeconds) => {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
};

// Accepts 10 digits with leading 0 (0569177683) or 9 digits without leading 0 (569177683),
// and strips +971 / 00971 if pasted from autofill.
const sanitizeUaeMobileInput = (raw = "") => {
  let digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("00971")) {
    digits = digits.slice(5);
  } else if (digits.startsWith("971") && digits.length > 9) {
    digits = digits.slice(3);
  }
  return digits.startsWith("0") ? digits.slice(0, 10) : digits.slice(0, 9);
};

// Canonical 10-digit UAE format (05XXXXXXXX / 0XXXXXXXXX) for backend APIs
const normalizeUaeMobile = (raw = "") => {
  const digits = sanitizeUaeMobileInput(raw);
  if (/^[1-9]\d{8}$/.test(digits)) {
    return `0${digits}`;
  }
  return digits;
};

const isValidUaeMobile = (raw = "") => /^0\d{9}$/.test(normalizeUaeMobile(raw));

const getCartItemImage = (elm) => {
  if (elm?.is_gift_card) return "/assets/images/gift-card.jpg";
  const apiBase = process.env.NEXT_PUBLIC_API_URL || "";
  if (elm?.image) {
    return elm.image.startsWith("http") ? elm.image : `${apiBase}storage/${elm.image}`;
  }
  if (elm?.images) {
    try {
      const parsed = Array.isArray(elm.images) ? elm.images : JSON.parse(elm.images);
      if (Array.isArray(parsed) && parsed[0]) {
        return parsed[0].startsWith("http") ? parsed[0] : `${apiBase}storage/${parsed[0]}`;
      }
    } catch {
      // Fallback below
    }
  }
  return "/assets/images/ahmed-favicon.png";
};

const TickIndicator = ({ selected }) => (
  <span
    className={`${styles.tickBox} ${selected ? styles.tickBoxSelected : ""}`}
    aria-hidden="true"
  >
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  </span>
);

const ChevronDownIcon = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

const CloseIcon = () => (
  <svg
    width="15"
    height="15"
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

export default function Checkout() {
  const [tabbyRemainingSeconds, setTabbyRemainingSeconds] = useState(0);
  const [coupons, setCoupons] = useState([]);
  const [couponLoading, setCouponLoading] = useState(false);
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  // Payment starts UNSELECTED so user must consciously pick a method
  const [selectedOption, setSelectedOption] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [createAccount, setCreateAccount] = useState(false);
  const [finalPriceState, setFinalPriceState] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Confirm Cash Order Blocker Modal + 8s Auto-Approve Timer State
  const [showCodConfirmModal, setShowCodConfirmModal] = useState(false);
  const [codCountdown, setCodCountdown] = useState(COD_AUTO_CONFIRM_SECONDS);

  // Verified phone registry (canonical 10-digit UAE numbers verified in this session)
  const [verifiedMobiles, setVerifiedMobiles] = useState([]);

  // Guest Step-1 Contact OTP State (mints guest storeOrder JWT & unlocks coupons)
  const [guestOtpStep, setGuestOtpStep] = useState("phone"); // "phone" | "code"
  const [guestOtpCode, setGuestOtpCode] = useState("");
  const [guestOtpChannel, setGuestOtpChannel] = useState("whatsapp");
  const [guestOtpLoading, setGuestOtpLoading] = useState(false);
  const [guestOtpError, setGuestOtpError] = useState(null);
  const [guestOtpSuccess, setGuestOtpSuccess] = useState(null);
  const [guestResendSeconds, setGuestResendSeconds] = useState(0);

  // Delivery / COD OTP State (for Logged-In COD or unverified alt-shipping recipient)
  const [deliveryOtpStep, setDeliveryOtpStep] = useState("phone"); // "phone" | "code"
  const [deliveryOtpCode, setDeliveryOtpCode] = useState("");
  const [deliveryOtpChannel, setDeliveryOtpChannel] = useState("whatsapp");
  const [deliveryOtpLoading, setDeliveryOtpLoading] = useState(false);
  const [deliveryOtpError, setDeliveryOtpError] = useState(null);
  const [deliveryOtpSuccess, setDeliveryOtpSuccess] = useState(null);
  const [deliveryResendSeconds, setDeliveryResendSeconds] = useState(0);

  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState(null);
  const [couponSuccess, setCouponSuccess] = useState(null);
  const [couponData, setCouponData] = useState(null);
  const [formData, setFormData] = useState({
    shippingAddress: {
      first_name: "",
      last_name: "",
      mobile: "",
      email: "",
      country: "AE",
      area: "",
      building: "",
      emirates: "",
    },
    billingAddress: {
      first_name: "",
      last_name: "",
      mobile: "",
      email: "",
      country: "AE",
      area: "",
      building: "",
      emirates: "",
    },
    shippingAdd: false,
    note: "",
    password: "",
  });
  const [isOrderSummaryOpen, setIsOrderSummaryOpen] = useState(false);
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressUpdateSuccess, setAddressUpdateSuccess] = useState(null);

  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [showManageAddressesModal, setShowManageAddressesModal] = useState(false);
  const [manageDeleteTargetId, setManageDeleteTargetId] = useState(null);
  const [manageActionLoadingId, setManageActionLoadingId] = useState(null);
  const [activePolicyModal, setActivePolicyModal] = useState(null); // "privacy" | "terms" | null
  const [isAddingNewAddress, setIsAddingNewAddress] = useState(false);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressSaveError, setAddressSaveError] = useState(null);
  const [newAddressForm, setNewAddressForm] = useState({
    area: "",
    building: "",
    emirates: "",
  });
  const [forceFocGiftPopup, setForceFocGiftPopup] = useState(false);
  const [resumeAfterBogoGate, setResumeAfterBogoGate] = useState(false);
  const [resumeOrderAfterFoc, setResumeOrderAfterFoc] = useState(false);
  const [allowFocAutoPopup, setAllowFocAutoPopup] = useState(false);
  const [focGiftEligibility, setFocGiftEligibility] = useState({
    isEligible: false,
    giftsNeeded: 0,
  });
  const [overlappingBogoCampaigns, setOverlappingBogoCampaigns] = useState([]);

  // REFS
  const checkoutFormRef = useRef(null);
  const addressModalRef = useRef(null);
  const modalAreaInputRef = useRef(null);
  const guestMobileInputRef = useRef(null);
  const guestOtpInputRef = useRef(null);
  const deliveryOtpInputRef = useRef(null);
  const deliveryOtpVaultRef = useRef(null);
  const deliverySectionRef = useRef(null);
  const paymentSectionRef = useRef(null);
  const termsSectionRef = useRef(null);
  const guestTokenMobileRef = useRef(null);
  const fetchedCouponsForMobileRef = useRef(null);
  const hasCleaned = useRef(false);
  const hasUserSelectedRef = useRef(false);
  const hasTrackedCheckout = useRef(false);
  const isSubmittingOrderRef = useRef(false);
  const executeStoreOrderRef = useRef(null);
  const focFeatureRef = useRef(null);
  const isCheckingFocRef = useRef(false);
  const bogoFeatureRef = useRef(null);
  const isCheckingBogoRef = useRef(false);

  const t = useTranslations("Tabby");
  const {
    shippingServiceCharges,
    vatTax,
    isLoading: isMenuLoading,
    error: isMenuError,
    currency,
  } = useMenu();
  const {
    cartProducts,
    totalPrice,
    freeShippingFlag,
    setOrderDetails,
    setCouponDataContext,
    setCartProducts,
    removeGiftFromCart,
    promotionsContext,
    hasPreBookItem,
  } = useContextElement();
  const router = useRouter();
  const locale = useLocale();
  const isRtl = locale === "ar";
  const { isLoggedIn } = useUser();
  const searchParams = useSearchParams();

  // Normalized Mobile Numbers & Security Flags
  const billingMobileRaw = (formData.billingAddress.mobile || "").trim();
  const normalizedBillingMobile = normalizeUaeMobile(billingMobileRaw);

  const deliveryMobileField = formData.shippingAdd ? "shippingAddress" : "billingAddress";
  const deliveryMobileRaw = (formData[deliveryMobileField]?.mobile || "").trim();
  const normalizedDeliveryMobile = normalizeUaeMobile(deliveryMobileRaw);

  const isGuestBillingVerified =
    !isLoggedIn &&
    Boolean(normalizedBillingMobile) &&
    verifiedMobiles.includes(normalizedBillingMobile);

  const isDeliveryMobileVerified =
    Boolean(normalizedDeliveryMobile) && verifiedMobiles.includes(normalizedDeliveryMobile);

  // Guest can ONLY view/apply promo codes once their billing phone is OTP-verified;
  // Logged-in users are already authenticated.
  const isPromoUnlocked = isLoggedIn || isGuestBillingVerified;

  // Does current state require delivery-level OTP (COD for any user, or alt-shipping)?
  const requiresDeliveryOtp =
    selectedOption === "cod" || Boolean(formData.shippingAdd);
  const needsDeliveryOtpNow = requiresDeliveryOtp && !isDeliveryMobileVerified;

  // Overall OTP gate:
  // - Guest MUST verify billing mobile (for storeOrder JWT)
  // - If COD or shippingAdd is active, active delivery mobile MUST also be verified
  const isOtpBlocking =
    (!isLoggedIn && !isGuestBillingVerified) || needsDeliveryOtpNow;

  // Clear COD selection if cart contains pre-book item
  useEffect(() => {
    if (hasPreBookItem && selectedOption === "cod") {
      setSelectedOption("");
    }
  }, [hasPreBookItem, selectedOption]);

  // Resend countdown timers
  useEffect(() => {
    if (guestResendSeconds <= 0) return;
    const id = setInterval(() => {
      setGuestResendSeconds((p) => (p <= 1 ? 0 : p - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [guestResendSeconds]);

  useEffect(() => {
    if (deliveryResendSeconds <= 0) return;
    const id = setInterval(() => {
      setDeliveryResendSeconds((p) => (p <= 1 ? 0 : p - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [deliveryResendSeconds]);

  // SECURITY: If a Guest edits their verified billing mobile to a different number,
  // revoke the issued guest JWT and purge any fetched/applied customer coupons immediately.
  useEffect(() => {
    if (isLoggedIn) return;
    const issuedFor = guestTokenMobileRef.current;
    if (issuedFor && normalizedBillingMobile !== issuedFor) {
      clearAccessToken();
      guestTokenMobileRef.current = null;
      fetchedCouponsForMobileRef.current = null;
      setVerifiedMobiles((prev) => prev.filter((m) => m !== issuedFor));
      setGuestOtpStep("phone");
      setGuestOtpCode("");
      setGuestOtpSuccess(null);
      setGuestOtpError(null);
      setCoupons([]);
      setCouponCode("");
      setCouponData(null);
      setCouponDataContext(null);
      setCouponSuccess(null);
      setCouponError(null);
      setCartProducts((prev) =>
        prev.map((item) => {
          const { is_coupon, value, coupon_type, ...rest } = item;
          return rest;
        })
      );
    }
  }, [isLoggedIn, normalizedBillingMobile, setCartProducts, setCouponDataContext]);

  // Reset delivery OTP step if delivery mobile changes to an unverified number
  useEffect(() => {
    if (!isDeliveryMobileVerified) {
      setDeliveryOtpStep("phone");
      setDeliveryOtpCode("");
      setDeliveryOtpSuccess(null);
      setDeliveryOtpError(null);
    }
  }, [normalizedDeliveryMobile, isDeliveryMobileVerified]);

  const triggerTabbyCooldown = (customMessage) => {
    const until = Date.now() + TABBY_COOLDOWN_MS;
    try {
      localStorage.setItem(TABBY_COOLDOWN_KEY, until.toString());
    } catch {}
    setTabbyRemainingSeconds(Math.ceil(TABBY_COOLDOWN_MS / 1000));

    // Reset to unselected instead of silently picking COD
    setSelectedOption((prev) => (prev === "tabby" ? "" : prev));

    const msg =
      customMessage ||
      (isRtl
        ? "تم إيقاف خدمة تابي مؤقتاً لمدة 10 دقائق. يرجى اختيار طريقة دفع أخرى."
        : "Tabby is paused for 10 minutes. Please select another payment method.");

    toast.warn(msg, {
      position: "bottom-right",
      autoClose: 6000,
    });
  };

  useEffect(() => {
    const calculateRemaining = () => {
      try {
        const storedUntil = localStorage.getItem(TABBY_COOLDOWN_KEY);
        if (!storedUntil) return 0;
        const remainingMs = Number(storedUntil) - Date.now();
        if (remainingMs <= 0) {
          localStorage.removeItem(TABBY_COOLDOWN_KEY);
          return 0;
        }
        return Math.ceil(remainingMs / 1000);
      } catch {
        return 0;
      }
    };

    setTabbyRemainingSeconds(calculateRemaining());
    const interval = setInterval(() => {
      const remaining = calculateRemaining();
      setTabbyRemainingSeconds(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (tabbyRemainingSeconds > 0 && selectedOption === "tabby") {
      setSelectedOption("");
    }
  }, [tabbyRemainingSeconds, selectedOption]);

  const removeGiftFromCartRef = useRef(removeGiftFromCart);
  useEffect(() => {
    removeGiftFromCartRef.current = removeGiftFromCart;
  });

  useEffect(() => {
    return () => {
      removeGiftFromCartRef.current(null, null, "foc");
    };
  }, []);

  useEffect(() => {
    if (hasCleaned.current) return;
    const hasBogoRegularItems = cartProducts.some(
      (item) =>
        !item.is_gift &&
        (Boolean(item.bogo_campaign) ||
          cartProducts.some(
            (g) =>
              g?.is_gift &&
              g?.type === "bogo" &&
              promotionsContext.some(
                (promo) =>
                  promo.campaign === g.campaign &&
                  (promo.buyProductIdSet
                    ? promo.buyProductIdSet.has(String(item.product_id))
                    : promo.buy_products?.some(
                        (buyItem) => String(buyItem.product_id) === String(item.product_id)
                      ))
              )
          ))
    );

    if (!hasBogoRegularItems) {
      const cleanedCart = cartProducts.map((item) => {
        const hasDiscount = item.discount != null;
        if (!hasDiscount) {
          const { is_coupon, value, ...rest } = item;
          return rest;
        }
        return item;
      });
      setCartProducts(cleanedCart);
      setCouponDataContext(null);
      hasCleaned.current = true;
    }
  }, [cartProducts, promotionsContext, setCartProducts, setCouponDataContext]);

  // Phase 1: Instant localStorage pre-fill for Logged-In users
  useEffect(() => {
    if (!isLoggedIn) return;
    let firstName = "",
      lastName = "",
      email = "",
      mobile = "",
      area = "",
      building = "",
      emirates = "";

    try {
      const userStr = localStorage.getItem("user");
      if (userStr) {
        const user = JSON.parse(atob(userStr));
        email = user.email || "";
        mobile = sanitizeUaeMobileInput(user.phone || user.mobile || "");
        if (user.name) {
          const [f, ...lArr] = user.name.split(" ");
          firstName = f || "";
          lastName = lArr.join(" ") || "";
        }
      }
    } catch {}

    try {
      const addrStr = localStorage.getItem("address");
      if (addrStr) {
        const addr = JSON.parse(atob(addrStr));
        area = addr.city || "";
        building = addr.address || "";
        emirates = addr.state || "";
      }
    } catch {}

    setFormData((prev) => ({
      ...prev,
      billingAddress: {
        ...prev.billingAddress,
        first_name: firstName,
        last_name: lastName,
        email,
        mobile,
        area,
        building,
        emirates,
      },
      shippingAddress: {
        ...prev.shippingAddress,
        first_name: firstName,
        last_name: lastName,
        email,
        mobile,
        area,
        building,
        emirates,
      },
    }));
  }, [isLoggedIn]);

  // Phase 2: Fetch saved addresses for Logged-In users
  useEffect(() => {
    if (!isLoggedIn) return;
    const raw = localStorage.getItem("user");
    if (!raw) return;
    let customer_id = null;
    try {
      customer_id = JSON.parse(atob(raw)).id;
    } catch {}
    if (!customer_id) return;

    apiClient("api/customerAddressDetails", {
      method: "POST",
      body: JSON.stringify({}),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.addresses && data.addresses.length) {
          const raw2 = localStorage.getItem("user");
          const userData = raw2 ? JSON.parse(atob(raw2)) : {};
          const parsed = data.addresses.map((addr) => {
            let buildingVal = addr.address || "";
            const areaVal = addr.area || addr.city || "";
            if (areaVal && buildingVal.startsWith(areaVal)) {
              buildingVal = buildingVal.substring(areaVal.length).trim();
            }

            return {
              id: addr.id,
              name: addr.name || userData?.name || "",
              email: addr.email || userData?.email || "",
              mobile: sanitizeUaeMobileInput(addr.phone || userData?.phone || ""),
              area: areaVal,
              building: buildingVal,
              emirates: addr.state || "",
              isDefault: addr.is_default === 1,
            };
          });

          let foundDefault = false;
          const parsedSingle = parsed.map((a) => {
            if (a.isDefault && !foundDefault) {
              foundDefault = true;
              return a;
            }
            return { ...a, isDefault: false };
          });
          setSavedAddresses(parsedSingle);

          const def = parsedSingle.find((a) => a.isDefault) || parsedSingle[0];
          if (def) {
            try {
              localStorage.setItem(
                "address",
                btoa(
                  JSON.stringify({
                    id: def.id,
                    city: def.area,
                    address: def.building,
                    state: def.emirates,
                    name: def.name,
                    email: def.email,
                    phone: def.mobile,
                    customer_id: userData.id,
                    is_default: 1,
                  })
                )
              );
            } catch {}

            if (!hasUserSelectedRef.current) {
              setSelectedAddressId(def.id);
              const [firstName = "", ...lastArr] = (def.name || "").split(" ");
              const lastName = lastArr.join(" ");
              setFormData((prev) => ({
                ...prev,
                billingAddress: {
                  ...prev.billingAddress,
                  first_name: firstName || prev.billingAddress.first_name,
                  last_name: lastName || prev.billingAddress.last_name,
                  email: def.email || prev.billingAddress.email,
                  mobile: def.mobile || prev.billingAddress.mobile,
                  area: def.area || prev.billingAddress.area,
                  building: def.building || prev.billingAddress.building,
                  emirates: def.emirates || prev.billingAddress.emirates,
                },
                shippingAddress: {
                  ...prev.shippingAddress,
                  first_name: firstName || prev.shippingAddress.first_name,
                  last_name: lastName || prev.shippingAddress.last_name,
                  email: def.email || prev.shippingAddress.email,
                  mobile: def.mobile || prev.shippingAddress.mobile,
                  area: def.area || prev.shippingAddress.area,
                  building: def.building || prev.shippingAddress.building,
                  emirates: def.emirates || prev.shippingAddress.emirates,
                },
              }));
            }
          }
        }
      })
      .catch(() => {});
  }, [isLoggedIn]);

  // SECURITY-HARDENED COUPON FETCH:
  // - Logged-in: uses ONLY authenticated profile's phone/email (never arbitrary unverified typing).
  // - Guest: strictly blocked until billingAddress.mobile has passed verifyOTP!
  useEffect(() => {
    let targetMobile = "";
    let targetEmail = "";

    if (isLoggedIn) {
      try {
        const raw = localStorage.getItem("user");
        const parsed = raw ? JSON.parse(atob(raw)) : null;
        targetMobile = normalizeUaeMobile(parsed?.phone || parsed?.mobile || "");
        targetEmail = parsed?.email || "";
      } catch {}
    } else if (isGuestBillingVerified) {
      targetMobile = normalizedBillingMobile;
      targetEmail = formData.billingAddress.email || "";
    }

    if (!/^0\d{9}$/.test(targetMobile)) return;
    if (fetchedCouponsForMobileRef.current === targetMobile) return;
    fetchedCouponsForMobileRef.current = targetMobile;

    const transformCouponData = (apiCoupons) => {
      if (!Array.isArray(apiCoupons)) return [];
      return apiCoupons
        .filter((coupon) => coupon.active === true)
        .map((coupon) => ({
          id: coupon.couponCode,
          code: coupon.couponCode,
          title: coupon.promotionName,
          description: `Get ${coupon.value}${coupon.baseOn === "Percent" ? "%" : " AED"} off`,
          value: coupon.value,
          coupon_type: coupon.baseOn ? coupon.baseOn.toLowerCase() : "percent",
          type: "customer",
          end_date: coupon.validTo,
          start_date: coupon.registrationDate,
          couponRegistrationId: coupon.couponRegistrationId,
          couponId: coupon.couponId,
          salesType: coupon.salesType,
          company: coupon.company,
          whsCode: coupon.whsCode,
        }));
    };

    const fetchCoupons = async () => {
      setCouponLoading(true);
      try {
        const apiUrl = `${process.env.NEXT_PUBLIC_SMARTVIEW_API_URL}Coupon/ActiveCoupons`;
        const response = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            salesType: "EComm",
            company: "UAE",
            mobileNo: targetMobile,
            email: targetEmail,
          }),
        });
        if (!response.ok) throw new Error(`API Error: ${response.status}`);
        const data = await response.json();
        setCoupons(transformCouponData(data.data));
      } catch {
        setCoupons([]);
      } finally {
        setCouponLoading(false);
      }
    };
    fetchCoupons();
  }, [isLoggedIn, isGuestBillingVerified, normalizedBillingMobile, formData.billingAddress.email]);

  useEffect(() => {
    if (!shippingServiceCharges?.length) return;
    const finalPrice = !freeShippingFlag
      ? parseFloat(shippingServiceCharges[0]?.price || 0) +
        totalPrice +
        parseFloat(shippingServiceCharges[1]?.price || 0)
      : totalPrice + parseFloat(shippingServiceCharges[1]?.price || 0);
    setFinalPriceState(finalPrice);
  }, [selectedOption, freeShippingFlag, shippingServiceCharges, totalPrice]);

  useEffect(() => {
    if (selectedOption !== "tabby" || tabbyRemainingSeconds > 0 || !shippingServiceCharges?.length)
      return;
    const tabbyCardScript = document.createElement("script");
    tabbyCardScript.src = "https://checkout.tabby.ai/tabby-card.js";
    tabbyCardScript.async = true;
    document.body.appendChild(tabbyCardScript);
    const finalPrice = !freeShippingFlag
      ? parseFloat(shippingServiceCharges[0]?.price || 0) +
        totalPrice +
        parseFloat(shippingServiceCharges[1]?.price || 0)
      : totalPrice + parseFloat(shippingServiceCharges[1]?.price || 0);
    tabbyCardScript.onload = () => {
      if (window.TabbyCard) {
        new window.TabbyCard({
          selector: "#tabbyCard",
          currency: "AED",
          lang: locale,
          price: finalPrice,
          size: "wide",
          theme: "black",
          header: true,
        });
      }
    };
    return () => {
      if (document.body.contains(tabbyCardScript)) {
        document.body.removeChild(tabbyCardScript);
      }
    };
  }, [
    selectedOption,
    tabbyRemainingSeconds,
    freeShippingFlag,
    shippingServiceCharges,
    totalPrice,
    locale,
  ]);

  useEffect(() => {
    if (searchParams.get("reset_tabby") === "1") {
      try {
        localStorage.removeItem(TABBY_COOLDOWN_KEY);
      } catch {}
      setTabbyRemainingSeconds(0);
      toast.info(isRtl ? "تمت إعادة تفعيل تابي" : "Tabby has been re-enabled.", {
        position: "bottom-right",
        autoClose: 3000,
      });
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }

    const errorMsg = searchParams.get("error");
    const paymentMethod = searchParams.get("payment_method");
    const paymentStatus = searchParams.get("payment_status");

    const isTabbyFailure =
      paymentMethod === "tabby" ||
      paymentStatus === "cancel" ||
      paymentStatus === "failure" ||
      (errorMsg &&
        (errorMsg.toLowerCase().includes("tabby") ||
          errorMsg.toLowerCase().includes("aborted the payment") ||
          errorMsg.toLowerCase().includes("canceled the payment") ||
          errorMsg.includes("ألغيت الدفعة") ||
          errorMsg.includes("تابي")));

    if (isTabbyFailure) {
      triggerTabbyCooldown(errorMsg);
      if (errorMsg) {
        setError(errorMsg);
        toast.error(errorMsg, { position: "bottom-right", autoClose: 5000 });
      }
      window.history.replaceState({}, "", window.location.pathname);
    } else if (errorMsg) {
      setError(errorMsg);
      toast.error(errorMsg, { position: "bottom-right", autoClose: 5000 });
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, [searchParams, isRtl]);

  // GA4 begin_checkout
  useEffect(() => {
    if (hasTrackedCheckout.current) return;
    if (!cartProducts || cartProducts.length === 0) return;
    hasTrackedCheckout.current = true;

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: "begin_checkout",
      ecommerce: {
        currency: "AED",
        value: parseFloat(totalPrice || 0),
        items: cartProducts
          .filter((item) => !item.is_gift)
          .map((item) => ({
            item_id: item.product_id?.toString(),
            item_name: item.product_name,
            price: parseFloat(item.price || 0),
            quantity: item.quantity || 1,
            item_category: item.category_name || "",
          })),
      },
    });
  }, [cartProducts, totalPrice]);

  // Escape key & initial focus for Add/Edit Address, Manage Addresses, and Policy modals
  useEffect(() => {
    const isAnyModalOpen =
      isAddingNewAddress ||
      isEditingAddress ||
      showManageAddressesModal ||
      Boolean(activePolicyModal);
    if (!isAnyModalOpen) return;

    if (isAddingNewAddress || isEditingAddress) {
      const tId = setTimeout(() => {
        if (modalAreaInputRef.current) modalAreaInputRef.current.focus();
      }, 60);
      const onEsc = (e) => {
        if (e.key === "Escape") {
          setIsAddingNewAddress(false);
          setIsEditingAddress(false);
          setEditingAddressId(null);
          setAddressSaveError(null);
        }
      };
      window.addEventListener("keydown", onEsc);
      return () => {
        clearTimeout(tId);
        window.removeEventListener("keydown", onEsc);
      };
    }

    const onEscOther = (e) => {
      if (e.key !== "Escape") return;
      if (activePolicyModal) {
        setActivePolicyModal(null);
      } else if (showManageAddressesModal) {
        setShowManageAddressesModal(false);
        setManageDeleteTargetId(null);
        setAddressSaveError(null);
      }
    };
    window.addEventListener("keydown", onEscOther);
    return () => window.removeEventListener("keydown", onEscOther);
  }, [isAddingNewAddress, isEditingAddress, showManageAddressesModal, activePolicyModal]);

  const focusNextBoxInScope = (currentEl, scopeEl) => {
    if (!currentEl || !scopeEl) return false;
    const boxes = Array.from(
      scopeEl.querySelectorAll('[data-checkout-box="true"]')
    ).filter(
      (el) =>
        !el.disabled &&
        !el.readOnly &&
        (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0)
    );
    const idx = boxes.indexOf(currentEl);
    if (idx !== -1 && idx + 1 < boxes.length) {
      const nextEl = boxes[idx + 1];
      nextEl.focus();
      if (typeof nextEl.scrollIntoView === "function") {
        nextEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      return true;
    }
    return false;
  };

  const handleCheckoutFormKeyDown = (e) => {
    if (
      e.key !== "Enter" ||
      e.defaultPrevented ||
      e.shiftKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    ) {
      return;
    }

    const target = e.target;
    if (!target || !checkoutFormRef.current) return;

    const tag = target.tagName;
    if (tag === "BUTTON" || tag === "A") return;

    if (tag === "INPUT" && target.type === "checkbox") {
      e.preventDefault();
      target.click();
      return;
    }

    if (tag === "INPUT" && target.type === "radio") {
      e.preventDefault();
      if (!target.checked) {
        target.click();
      }
      const termsInput = document.getElementById("terms-agreement");
      if (termsInput) {
        termsInput.focus();
        termsInput.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      return;
    }

    if (target.dataset?.checkoutBox === "true" || tag === "INPUT" || tag === "SELECT") {
      e.preventDefault();
      const moved = focusNextBoxInScope(target, checkoutFormRef.current);
      if (!moved) {
        if (!selectedOption) {
          const firstPaymentRadio = document.getElementById(
            "checkout_payment_method_paytabs"
          );
          if (firstPaymentRadio) {
            firstPaymentRadio.focus();
            paymentSectionRef.current?.scrollIntoView({
              behavior: "smooth",
              block: "nearest",
            });
            return;
          }
        }
        if (!termsAccepted) {
          const termsInput = document.getElementById("terms-agreement");
          if (termsInput) {
            termsInput.focus();
            termsInput.scrollIntoView({ behavior: "smooth", block: "nearest" });
            return;
          }
        }
        const submitBtn = checkoutFormRef.current.querySelector('button[type="submit"]');
        if (submitBtn && !submitBtn.disabled) {
          submitBtn.focus();
        } else {
          target.blur();
        }
      }
    }
  };

  const handleAddressModalKeyDown = (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (!target || target.tagName === "BUTTON") return;
    e.preventDefault();
    const moved = focusNextBoxInScope(target, addressModalRef.current);
    if (!moved && !addressSaving) {
      saveNewAddress();
    }
  };

  // COD Confirmation Modal: 8-second Auto-Approve Countdown & Escape key handler
  useEffect(() => {
    if (!showCodConfirmModal || isLoading) return;

    setCodCountdown(COD_AUTO_CONFIRM_SECONDS);

    const tickInterval = setInterval(() => {
      setCodCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    const autoApproveTimeout = setTimeout(() => {
      if (executeStoreOrderRef.current && !isSubmittingOrderRef.current) {
        executeStoreOrderRef.current();
      }
    }, COD_AUTO_CONFIRM_SECONDS * 1000);

    const handleKeyDown = (e) => {
      if (e.key === "Escape" && !isSubmittingOrderRef.current) {
        setShowCodConfirmModal(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      clearInterval(tickInterval);
      clearTimeout(autoApproveTimeout);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showCodConfirmModal, isLoading]);

  const handleRadioChange = (event) => {
    const value = event.target.value;
    if (value === "tabby" && tabbyRemainingSeconds > 0) {
      toast.warn(
        isRtl
          ? `خدمة تابي متوقفة مؤقتاً (${formatTabbyCountdown(tabbyRemainingSeconds)}). يرجى اختيار طريقة دفع أخرى.`
          : `Tabby is paused (${formatTabbyCountdown(tabbyRemainingSeconds)} left). Please select another payment method.`,
        { position: "bottom-right", autoClose: 4000 }
      );
      return;
    }
    setSelectedOption(value);
    if (fieldErrors.payment_method) {
      setFieldErrors((prev) => ({ ...prev, payment_method: undefined }));
    }
  };

  const selectSavedAddress = (addr) => {
    hasUserSelectedRef.current = true;
    setSelectedAddressId(addr.id);
    setFormData((prev) => ({
      ...prev,
      billingAddress: {
        ...prev.billingAddress,
        area: addr.area,
        building: addr.building,
        emirates: addr.emirates,
        mobile: addr.mobile || prev.billingAddress.mobile,
      },
      shippingAddress: {
        ...prev.shippingAddress,
        area: addr.area,
        building: addr.building,
        emirates: addr.emirates,
        mobile: addr.mobile || prev.shippingAddress.mobile,
      },
    }));
  };

  const handleNewAddressChange = (e) => {
    const { name, value } = e.target;
    setNewAddressForm((prev) => ({ ...prev, [name]: value }));
  };

  const saveNewAddress = async () => {
    if (!isEditingAddress && savedAddresses.length >= 2) {
      setAddressSaveError(
        isRtl ? "يمكنك حفظ عنوانين فقط (المنزل وآخر)." : "You can save up to 2 addresses."
      );
      return;
    }
    if (
      !newAddressForm.area.trim() ||
      !newAddressForm.building.trim() ||
      !newAddressForm.emirates.trim()
    ) {
      setAddressSaveError(
        isRtl ? "يرجى تعبئة جميع الحقول." : "All address fields are required."
      );
      return;
    }
    setAddressSaving(true);
    setAddressSaveError(null);
    try {
      const raw = localStorage.getItem("user");
      const userData = raw ? JSON.parse(atob(raw)) : {};
      const customer_id = userData.id;

      const isEditing = isEditingAddress;
      const targetAddressId = isEditing ? (editingAddressId || selectedAddressId) : -1;

      const resp = await apiClient("api/customerAddressUpdate", {
        method: "POST",
        body: JSON.stringify({
          address_id: targetAddressId,
          customer_id,
          name: userData.name || "",
          email: userData.email || "",
          mobile: normalizeUaeMobile(userData.phone || formData.billingAddress.mobile || ""),
          country: "AE",
          address: `${newAddressForm.area} ${newAddressForm.building}`,
          area: newAddressForm.area,
          city: newAddressForm.emirates,
          state: newAddressForm.emirates,
          is_default: isEditing
            ? savedAddresses.find((a) => a.id === targetAddressId)?.isDefault
              ? 1
              : 0
            : savedAddresses.length === 0
            ? 1
            : 0,
        }),
      });
      const res = await resp.json();

      if (isEditing) {
        setSavedAddresses((prev) =>
          prev.map((a) =>
            a.id === targetAddressId
              ? {
                  ...a,
                  area: newAddressForm.area,
                  building: newAddressForm.building,
                  emirates: newAddressForm.emirates,
                }
              : a
          )
        );
        if (targetAddressId === selectedAddressId) {
          selectSavedAddress({
            id: targetAddressId,
            area: newAddressForm.area,
            building: newAddressForm.building,
            emirates: newAddressForm.emirates,
            name: userData.name || "",
            email: userData.email || "",
            mobile: sanitizeUaeMobileInput(userData.phone || ""),
          });
        }
        setIsEditingAddress(false);
        setEditingAddressId(null);
        setAddressUpdateSuccess(isRtl ? "تم تحديث العنوان" : "Address updated.");
        setTimeout(() => setAddressUpdateSuccess(null), 3000);
      } else {
        const newId = res?.id || res?.addresses?.id || Date.now();
        const isFirst = savedAddresses.length === 0;
        const newAddr = {
          id: newId,
          name: userData.name || "",
          email: userData.email || "",
          mobile: sanitizeUaeMobileInput(userData.phone || ""),
          area: newAddressForm.area,
          building: newAddressForm.building,
          emirates: newAddressForm.emirates,
          isDefault: isFirst,
        };
        setSavedAddresses((prev) => [...prev, newAddr]);
        selectSavedAddress(newAddr);
        setIsAddingNewAddress(false);
      }
      setNewAddressForm({ area: "", building: "", emirates: "" });
    } catch {
      setAddressSaveError(
        isRtl ? "تعذر حفظ العنوان. حاول مرة أخرى." : "Could not save address. Please try again."
      );
    } finally {
      setAddressSaving(false);
    }
  };

  const handleSetDefaultSavedAddress = async (addr) => {
    if (!addr || addr.isDefault) return;
    setManageActionLoadingId(addr.id);
    setAddressSaveError(null);
    try {
      const raw = localStorage.getItem("user");
      const userData = raw ? JSON.parse(atob(raw)) : {};

      const resp = await apiClient("api/customerAddressUpdate", {
        method: "POST",
        body: JSON.stringify({
          address_id: addr.id,
          customer_id: userData.id,
          name: addr.name || userData.name || "",
          email: addr.email || userData.email || "",
          mobile: normalizeUaeMobile(addr.mobile || userData.phone || ""),
          country: "AE",
          address: `${addr.area} ${addr.building}`,
          area: addr.area,
          city: addr.area,
          state: addr.emirates,
          is_default: 1,
        }),
      });

      if (resp.ok) {
        setSavedAddresses((prev) =>
          prev.map((a) => ({
            ...a,
            isDefault: a.id === addr.id,
          }))
        );
        selectSavedAddress({ ...addr, isDefault: true });
        try {
          localStorage.setItem(
            "address",
            btoa(
              JSON.stringify({
                id: addr.id,
                name: addr.name || userData.name || "",
                email: addr.email || userData.email || "",
                phone: addr.mobile || userData.phone || "",
                country: "AE",
                state: addr.emirates,
                city: addr.emirates,
                area: addr.area,
                address: `${addr.area} ${addr.building}`,
                customer_id: userData.id,
                is_default: 1,
              })
            )
          );
        } catch {}
      }
    } catch {
      setAddressSaveError(
        isRtl ? "تعذر تعيين العنوان الافتراضي." : "Could not set default address."
      );
    } finally {
      setManageActionLoadingId(null);
    }
  };

  const handleConfirmDeleteSavedAddress = async (addr) => {
    if (!addr) return;
    setManageActionLoadingId(addr.id);
    setAddressSaveError(null);
    try {
      const resp = await apiClient("api/customerAddressDelete", {
        method: "POST",
        body: JSON.stringify({ address_id: addr.id }),
      });
      const res = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAddressSaveError(
          res?.message || (isRtl ? "تعذر حذف العنوان." : "Failed to delete address.")
        );
        return;
      }

      const remaining = savedAddresses.filter((a) => a.id !== addr.id);
      setSavedAddresses(remaining);
      setManageDeleteTargetId(null);

      if (remaining.length > 0) {
        const nextSelected =
          selectedAddressId === addr.id
            ? remaining.find((a) => a.isDefault) || remaining[0]
            : remaining.find((a) => a.id === selectedAddressId) || remaining[0];
        selectSavedAddress(nextSelected);
      } else {
        setSelectedAddressId(null);
        try {
          localStorage.removeItem("address");
        } catch {}
        setFormData((prev) => ({
          ...prev,
          billingAddress: { ...prev.billingAddress, area: "", building: "", emirates: "" },
          shippingAddress: { ...prev.shippingAddress, area: "", building: "", emirates: "" },
        }));
      }
    } catch {
      setAddressSaveError(
        isRtl ? "تعذر حذف العنوان. حاول مرة أخرى." : "Failed to delete address. Please try again."
      );
    } finally {
      setManageActionLoadingId(null);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    if (name.startsWith("shipping") || name.startsWith("billing")) {
      const addressField = name.startsWith("shipping") ? "shippingAddress" : "billingAddress";
      const fieldName = name.split(".")[1];
      const sanitizedVal =
        fieldName === "mobile" ? sanitizeUaeMobileInput(value) : value;
      setFormData((prevData) => ({
        ...prevData,
        [addressField]: {
          ...prevData[addressField],
          [fieldName]: sanitizedVal,
        },
      }));
      const errKey = name.startsWith("shipping") ? `shipping_${fieldName}` : fieldName;
      if (fieldErrors[errKey] || fieldErrors[fieldName]) {
        setFieldErrors((prev) => ({
          ...prev,
          [errKey]: undefined,
          [fieldName]: undefined,
        }));
      }
    } else {
      setFormData((prevData) => ({ ...prevData, [name]: value }));
    }
  };

  const handleDeliveryMobileInlineChange = (e) => {
    const digits = sanitizeUaeMobileInput(e.target.value);
    setFormData((prev) => ({
      ...prev,
      [deliveryMobileField]: {
        ...prev[deliveryMobileField],
        mobile: digits,
      },
    }));
    setDeliveryOtpError(null);
    if (fieldErrors.mobile || fieldErrors.shipping_mobile) {
      setFieldErrors((prev) => ({
        ...prev,
        mobile: undefined,
        shipping_mobile: undefined,
      }));
    }
  };

  const handleCheckboxChange = () => {
    const willOpen = !formData.shippingAdd;
    setFormData((prevData) => {
      const newShipDifferent = !prevData.shippingAdd;
      return {
        ...prevData,
        shippingAdd: newShipDifferent,
        shippingAddress: {
          first_name: "",
          last_name: "",
          mobile: "",
          email: "",
          country: "AE",
          area: "",
          building: "",
          emirates: "",
        },
      };
    });
    setDeliveryOtpStep("phone");
    setDeliveryOtpCode("");
    setDeliveryOtpSuccess(null);
    setDeliveryOtpError(null);
    if (willOpen) {
      setTimeout(() => {
        document.getElementById("shipping_first_name")?.focus();
      }, 60);
    }
  };

  const handleCouponChange = (e) => {
    setCouponCode(e.target.value);
    setCouponSuccess(null);
    setCouponError(null);
    setCouponData(null);
    setCouponDataContext(null);

    const cleanedCart = cartProducts.map((item) => {
      const { is_coupon, value, coupon_type, ...rest } = item;
      return rest;
    });
    setCartProducts(cleanedCart);
  };

  const handleSelectCoupon = (code, id) => {
    setCouponData(null);
    setCouponCode(code);
    setCopiedId(id);
    setShowCouponModal(false);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const handleCopy = (code, id) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const removeCoupon = () => {
    setCouponCode("");
    setCouponSuccess(null);
    setCouponError(null);
    setCouponData(null);
    setCouponDataContext(null);

    const cleanedCart = cartProducts.map((item) => {
      const { is_coupon, value, coupon_type, ...rest } = item;
      return rest;
    });
    setCartProducts(cleanedCart);
  };

  const isGiftSetItem = (item) =>
    Number(item?.category_id) === 4 ||
    String(item?.category_name || "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "")
      .includes("giftset");

  const focusGuestOtpSection = () => {
    if (deliverySectionRef.current) {
      deliverySectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setTimeout(() => {
      const target =
        guestOtpStep === "code" ? guestOtpInputRef.current : guestMobileInputRef.current;
      if (target) target.focus();
    }, 320);
  };

  const focusDeliveryOtpSection = () => {
    if (deliveryOtpVaultRef.current) {
      deliveryOtpVaultRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        if (deliveryOtpInputRef.current) deliveryOtpInputRef.current.focus();
      }, 320);
    }
  };

  const applyCoupon = async (e) => {
    if (e?.preventDefault) e.preventDefault();

    if (!isPromoUnlocked) {
      setCouponError(
        isRtl ? "يرجى تأكيد رقم الهاتف أولاً." : "Verify your mobile number first."
      );
      focusGuestOtpSection();
      return;
    }

    if (!couponCode.trim()) {
      setCouponError(isRtl ? "أدخل رمز الكوبون" : "Enter a promo code.");
      return;
    }

    let authUser = null;
    if (isLoggedIn) {
      try {
        authUser = JSON.parse(atob(localStorage.getItem("user")));
      } catch {}
    }

    const verifiedCouponMobile = isLoggedIn
      ? normalizeUaeMobile(authUser?.phone || authUser?.mobile || "")
      : normalizedBillingMobile;
    const verifiedCouponEmail = isLoggedIn
      ? authUser?.email || ""
      : formData.billingAddress.email || "";

    const eligibleItems = cartProducts.filter((item) => {
      const isBogoProduct =
        Boolean(item.bogo_campaign) ||
        cartProducts.some(
          (g) =>
            g?.is_gift &&
            g?.type === "bogo" &&
            promotionsContext.some(
              (promo) =>
                promo.campaign === g.campaign &&
                (promo.buyProductIdSet
                  ? promo.buyProductIdSet.has(String(item.product_id))
                  : promo.buy_products?.some(
                      (buyItem) => String(buyItem.product_id) === String(item.product_id)
                    ))
            )
        );
      return (
        !item.discount &&
        !isBogoProduct &&
        !item.is_gift &&
        !item.collection_name &&
        !isGiftSetItem(item)
      );
    });

    if (eligibleItems.length === 0) {
      setCouponError(
        isRtl
          ? "هذا الكوبون لا ينطبق على منتجات الحقيبة."
          : "This code does not apply to the items in your bag."
      );
      setCouponCode("");
      return;
    }

    const code = couponCode.trim().toLowerCase();
    const validCoupon = coupons.find((c) => c.code.toLowerCase() === code);

    const payload = {
      company: "UAE",
      salesType: "EComm",
      couponRegistrationId: validCoupon ? validCoupon.couponRegistrationId : 0,
      couponCode: validCoupon ? "" : couponCode.trim(),
      mobileNo: verifiedCouponMobile,
      email: verifiedCouponEmail,
    };

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SMARTVIEW_API_URL}Coupon/ActiveCoupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        setCouponError(isRtl ? "رمز الكوبون غير صالح أو منتهي." : "Invalid or expired code.");
        setCouponCode("");
        return;
      }

      const data = await res.json();
      let apiCoupon = data.data && data.data[0];

      if (apiCoupon && !validCoupon) {
        apiCoupon = {
          id: apiCoupon.couponCode,
          code: apiCoupon.couponCode,
          title: apiCoupon.promotionName,
          description: apiCoupon.promotionName,
          value: apiCoupon.value,
          coupon_type:
            apiCoupon.baseOn === "P" ||
            apiCoupon.baseOn === "Percent" ||
            apiCoupon.baseOn?.toLowerCase() === "percent"
              ? "percent"
              : "amount",
          type: "customer",
          end_date: apiCoupon.validTo,
          start_date: apiCoupon.registrationDate,
          couponRegistrationId: apiCoupon.couponRegistrationId,
          salesType: apiCoupon.salesType,
          company: apiCoupon.company,
          whsCode: apiCoupon.whsCode,
        };
      }

      const couponToApply = validCoupon || apiCoupon;
      if (!couponToApply) {
        setCouponError(isRtl ? "رمز الكوبون غير صالح أو منتهي." : "Invalid or expired code.");
        setCouponCode("");
        return;
      }

      const updatedCartProducts = cartProducts.map((item) => {
        const isBogoProduct =
          Boolean(item.bogo_campaign) ||
          cartProducts.some(
            (g) =>
              g?.is_gift &&
              g?.type === "bogo" &&
              promotionsContext.some(
                (promo) =>
                  promo.campaign === g.campaign &&
                  (promo.buyProductIdSet
                    ? promo.buyProductIdSet.has(String(item.product_id))
                    : promo.buy_products?.some(
                        (buyItem) => String(buyItem.product_id) === String(item.product_id)
                      ))
              )
          );
        const isEligible =
          !item.discount && !isBogoProduct && !item.is_gift && !isGiftSetItem(item);
        return {
          ...item,
          ...(isEligible
            ? {
                is_coupon: true,
                value: couponToApply.value,
                coupon_type: couponToApply.coupon_type,
              }
            : {}),
        };
      });

      setCartProducts(updatedCartProducts);
      setCouponError(null);
      setCouponData(couponToApply);
      setCouponDataContext(couponToApply);
      setCouponSuccess(
        isRtl ? `تم تطبيق الكوبون ${couponToApply.code}` : `Code ${couponToApply.code} applied.`
      );
    } catch {
      setCouponError(isRtl ? "تعذر التحقق من الكوبون." : "Could not check code. Try again.");
    }
  };

  // Shared OTP API helpers (WhatsApp-first; SMS or Both on user fallback)
  const requestOtpForMobile = async ({
    rawMobile,
    channel = "whatsapp",
    customerName = null,
    customerEmail = null,
    setLoadingState,
    setErrorState,
    setSuccessState,
    onSentSuccess,
  }) => {
    setLoadingState(true);
    setErrorState(null);
    setSuccessState(null);

    if (!rawMobile) {
      setErrorState(isRtl ? "أدخل رقم الهاتف المتحرك" : "Mobile number is required.");
      setLoadingState(false);
      return;
    }

    if (!isValidUaeMobile(rawMobile)) {
      setErrorState(
        isRtl
          ? "أدخل رقم هاتف إماراتي صحيح (501234567 أو 0501234567)"
          : "Enter a valid UAE mobile number (501234567 or 0501234567)."
      );
      setLoadingState(false);
      return;
    }

    const canonicalMobile = normalizeUaeMobile(rawMobile);

    try {
      const result = await sendOtpRequest({
        mobile: canonicalMobile,
        channel,
        flag: "checkout",
        name: customerName || null,
        email: customerEmail || null,
      });

      if (!result.ok) {
        throw new Error(
          isRtl ? "تعذر إرسال الرمز. حاول مرة أخرى." : "Could not send code. Please try again."
        );
      }

      if (result.sent) {
        setSuccessState(null);
        setErrorState(null);
        onSentSuccess(result.channel);
      } else {
        setErrorState(
          result.message ||
            (isRtl ? "تعذر إرسال الرمز." : "Could not send code to this number.")
        );
      }
    } catch (err) {
      setErrorState(err.message);
    } finally {
      setLoadingState(false);
    }
  };

  const confirmOtpForMobile = async ({
    rawMobile,
    otpValue,
    isGuestPrimary,
    customerName = null,
    customerEmail = null,
    setLoadingState,
    setErrorState,
    setSuccessState,
    onVerifiedSuccess,
  }) => {
    setLoadingState(true);
    setErrorState(null);

    const cleanOtp = (otpValue || "").trim();
    if (!cleanOtp) {
      setErrorState(isRtl ? "أدخل رمز التحقق" : "Enter the verification code.");
      setSuccessState(null);
      setLoadingState(false);
      return;
    }

    if (!/^\d+$/.test(cleanOtp)) {
      setErrorState(isRtl ? "رمز التحقق غير صالح" : "Invalid code.");
      setSuccessState(null);
      setLoadingState(false);
      return;
    }

    const canonicalMobile = normalizeUaeMobile(rawMobile);

    try {
      const verifyPayload = {
        mobile: canonicalMobile,
        otp: cleanOtp,
        flag: "checkout",
      };
      if (customerName) verifyPayload.name = customerName;
      if (customerEmail) verifyPayload.email = customerEmail;

      const result = await verifyOtpRequest(verifyPayload);

      if (!result.ok) {
        throw new Error(
          isRtl ? "تعذر التحقق من الرمز. حاول مرة أخرى." : "Verification failed. Please try again."
        );
      }

      const { data } = result;
      if (result.verified) {
        setSuccessState(
          result.message || (isRtl ? "تم التحقق من الرقم" : "Mobile number verified.")
        );
        setErrorState(null);
        setVerifiedMobiles((prev) =>
          prev.includes(canonicalMobile) ? prev : [...prev, canonicalMobile]
        );

        // Issue guest JWT only when guest verifies primary billing mobile (never clobber logged-in JWT)
        if (!isLoggedIn && isGuestPrimary && data.access_token) {
          setAccessToken(data.access_token);
          guestTokenMobileRef.current = canonicalMobile;
        } else if (!isLoggedIn && !getAccessToken() && data.access_token) {
          setAccessToken(data.access_token);
          guestTokenMobileRef.current = canonicalMobile;
        }

        if (fieldErrors.otp) {
          setFieldErrors((prev) => ({ ...prev, otp: undefined }));
        }

        toast.success(isRtl ? "تم تأكيد رقم الهاتف" : "Mobile number verified.", {
          position: "bottom-right",
          autoClose: 2500,
        });
        if (typeof onVerifiedSuccess === "function") {
          onVerifiedSuccess();
        }
      } else {
        setErrorState(
          result.message || (isRtl ? "رمز التحقق غير صحيح" : "Incorrect code.")
        );
        setSuccessState(null);
      }
    } catch (err) {
      setErrorState(err.message);
    } finally {
      setLoadingState(false);
    }
  };

  const getFormattedContactName = (addr) =>
    [addr?.first_name, addr?.last_name]
      .map((part) => (part || "").trim())
      .filter(Boolean)
      .join(" ");

  const handleSendGuestOtp = (e, channel = "whatsapp", isResend = false) => {
    if (e?.preventDefault) e.preventDefault();

    if (!formData.billingAddress.first_name.trim()) {
      const firstNameErr = isRtl ? "الاسم الأول مطلوب" : "First name is required.";
      setFieldErrors((prev) => ({ ...prev, first_name: firstNameErr }));
      setGuestOtpError(firstNameErr);
      document.getElementById("checkout_first_name")?.focus();
      return;
    }

    const customerName = getFormattedContactName(formData.billingAddress);
    const customerEmail = (formData.billingAddress.email || "").trim();

    requestOtpForMobile({
      rawMobile: billingMobileRaw,
      channel,
      customerName,
      customerEmail,
      setLoadingState: setGuestOtpLoading,
      setErrorState: setGuestOtpError,
      setSuccessState: setGuestOtpSuccess,
      onSentSuccess: (usedChannel) => {
        setGuestOtpChannel(usedChannel || channel);
        setGuestOtpStep("code");
        setGuestResendSeconds(isResend ? 60 : 0);
        setGuestOtpCode("");
        setTimeout(() => {
          if (guestOtpInputRef.current) guestOtpInputRef.current.focus();
        }, 120);
      },
    });
  };

  const handleVerifyGuestOtp = (e) => {
    if (e?.preventDefault) e.preventDefault();
    const customerName = getFormattedContactName(formData.billingAddress);
    const customerEmail = (formData.billingAddress.email || "").trim();

    confirmOtpForMobile({
      rawMobile: billingMobileRaw,
      otpValue: guestOtpCode,
      isGuestPrimary: true,
      customerName,
      customerEmail,
      setLoadingState: setGuestOtpLoading,
      setErrorState: setGuestOtpError,
      setSuccessState: setGuestOtpSuccess,
      onVerifiedSuccess: () => {
        setTimeout(() => {
          const nextField =
            document.getElementById("billing_emirates") ||
            document.getElementById("checkout_street_address");
          if (nextField) nextField.focus();
        }, 80);
      },
    });
  };

  const handleSendDeliveryOtp = (e, channel = "whatsapp", isResend = false) => {
    if (e?.preventDefault) e.preventDefault();
    const deliveryAddr = formData.shippingAdd
      ? formData.shippingAddress
      : formData.billingAddress;
    const customerName = getFormattedContactName(deliveryAddr);
    const customerEmail = (deliveryAddr.email || "").trim();

    requestOtpForMobile({
      rawMobile: deliveryMobileRaw,
      channel,
      customerName,
      customerEmail,
      setLoadingState: setDeliveryOtpLoading,
      setErrorState: setDeliveryOtpError,
      setSuccessState: setDeliveryOtpSuccess,
      onSentSuccess: (usedChannel) => {
        setDeliveryOtpChannel(usedChannel || channel);
        setDeliveryOtpStep("code");
        setDeliveryResendSeconds(isResend ? 60 : 0);
        setDeliveryOtpCode("");
        setTimeout(() => {
          if (deliveryOtpInputRef.current) deliveryOtpInputRef.current.focus();
        }, 120);
      },
    });
  };

  const handleVerifyDeliveryOtp = (e) => {
    if (e?.preventDefault) e.preventDefault();
    const deliveryAddr = formData.shippingAdd
      ? formData.shippingAddress
      : formData.billingAddress;
    const customerName = getFormattedContactName(deliveryAddr);
    const customerEmail = (deliveryAddr.email || "").trim();

    confirmOtpForMobile({
      rawMobile: deliveryMobileRaw,
      otpValue: deliveryOtpCode,
      isGuestPrimary: !formData.shippingAdd,
      customerName,
      customerEmail,
      setLoadingState: setDeliveryOtpLoading,
      setErrorState: setDeliveryOtpError,
      setSuccessState: setDeliveryOtpSuccess,
    });
  };

  const renderSummaryItemPrice = (elm) => {
    if (elm.is_gift) {
      const origVal =
        Number(elm.original_price ?? elm.price ?? 0) * (Number(elm.quantity) || 1);
      return (
        <div className={styles.summaryItemPriceCol}>
          <span className={styles.summaryGiftNote}>{isRtl ? "هدية مجانية" : "Free gift"}</span>
          {origVal > 0 && (
            <span className={styles.priceOld}>
              {origVal.toFixed(2)} {currency.symbol}
            </span>
          )}
        </div>
      );
    }

    const currentUTC = new Date();
    const currentGST = new Date(currentUTC.getTime() + 4 * 60 * 60 * 1000);
    const current_date_time = currentGST.toISOString().slice(0, 19).replace("T", " ");
    const bogoFreeQty = Number(elm.bogo_free_qty || 0);
    const paidQty = Math.max(0, (elm.quantity || 0) - bogoFreeQty);
    let itemPrice = elm.price;

    if (bogoFreeQty > 0) {
      return (
        <div className={styles.summaryItemPriceCol}>
          <span className={styles.priceCurrent}>
            {(itemPrice * paidQty).toFixed(2)} {currency.symbol}
          </span>
          <span className={styles.priceOld}>
            {(itemPrice * elm.quantity).toFixed(2)} {currency.symbol}
          </span>
          <span className={styles.summaryGiftNote}>
            {bogoFreeQty} {isRtl ? "مجاناً" : "free"}
          </span>
        </div>
      );
    }

    if (
      elm?.discount &&
      new Date(current_date_time) >= new Date(elm.discount.start_date) &&
      new Date(current_date_time) <= new Date(elm.discount.end_date)
    ) {
      if (elm.discount.discount_type === "percent") {
        itemPrice = elm.price - (elm.price / 100) * elm.discount.value;
      } else if (elm.discount.discount_type === "amount") {
        itemPrice = elm.discount.final_price;
      }
      return (
        <div className={styles.summaryItemPriceCol}>
          <span className={styles.priceCurrent}>
            {(itemPrice * elm.quantity).toFixed(2)} {currency.symbol}
          </span>
          <span className={styles.priceOld}>
            {(elm.price * elm.quantity).toFixed(2)} {currency.symbol}
          </span>
        </div>
      );
    }

    if (couponData && couponData.type === "customer" && elm.is_coupon) {
      const cType = (couponData.coupon_type || elm.coupon_type || "percent")
        .toString()
        .toLowerCase();
      const cVal = Number(couponData.value ?? elm.value ?? 0);
      if (cType === "percent" || cType === "p") {
        itemPrice = elm.price - (elm.price / 100) * cVal;
      } else if (cType === "amount" || cType === "a") {
        itemPrice = Math.max(0, elm.price - cVal);
      }
      return (
        <div className={styles.summaryItemPriceCol}>
          <span className={styles.priceCurrent}>
            {(itemPrice * elm.quantity).toFixed(2)} {currency.symbol}
          </span>
          <span className={styles.priceOld}>
            {(elm.price * elm.quantity).toFixed(2)} {currency.symbol}
          </span>
        </div>
      );
    }

    return (
      <div className={styles.summaryItemPriceCol}>
        <span className={styles.priceCurrent}>
          {(elm.price * elm.quantity).toFixed(2)} {currency.symbol}
        </span>
      </div>
    );
  };

  const isExpired = (end_date) => new Date(end_date) < new Date();

  const mapProductsFromFormData = (products) => {
    const mapped = [];
    products.forEach((item) => {
      if (item.bogo_free_qty && item.bogo_free_qty > 0) {
        const paidQty = (item.quantity || 0) - item.bogo_free_qty;
        if (paidQty > 0) {
          mapped.push({
            product_id: item.product_id,
            product_name: item.product_name,
            quantity: paidQty,
            product_qty: item.product_qty ?? null,
            ...(item.added_at ? { added_at: item.added_at } : {}),
            category_name: item.category_name,
            subcategory_name: item.subcategory_name,
            collection_name: item.collection_name || null,
            coupon: item.coupon,
            discount: null,
            _original_discount: item._original_discount || null,
            ...("is_coupon" in item && { is_coupon: item.is_coupon }),
            ...("coupon_type" in item && { coupon_type: item.coupon_type }),
            ...("value" in item && { value: item.value }),
          });
        }
        mapped.push({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.bogo_free_qty,
          product_qty: item.product_qty ?? null,
          ...(item.added_at ? { added_at: item.added_at } : {}),
          category_name: item.category_name,
          subcategory_name: item.subcategory_name,
          collection_name: item.collection_name || null,
          coupon: [],
          discount: null,
          is_gift: true,
          type: "bogo",
          campaign: item.bogo_campaign,
        });
      } else if (item.is_gift) {
        mapped.push({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          product_qty: item.product_qty ?? null,
          ...(item.added_at ? { added_at: item.added_at } : {}),
          category_name: item.category_name,
          subcategory_name: item.subcategory_name,
          collection_name: item.collection_name || null,
          coupon: [],
          discount: null,
          is_gift: true,
          type: item.type || "foc",
          campaign: item.campaign || null,
        });
      } else {
        mapped.push({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          product_qty: item.product_qty ?? null,
          ...(item.added_at ? { added_at: item.added_at } : {}),
          category_name: item.category_name,
          subcategory_name: item.subcategory_name,
          collection_name: item.collection_name || null,
          coupon: item.coupon,
          discount: item.discount,
          ...("_original_discount" in item && { _original_discount: item._original_discount }),
          ...("is_coupon" in item && { is_coupon: item.is_coupon }),
          ...("is_gift" in item && { is_gift: item.is_gift }),
          ...("coupon_type" in item && { coupon_type: item.coupon_type }),
          ...("value" in item && { value: item.value }),
          ...("campaign" in item && { campaign: item.campaign }),
          ...("type" in item && { type: item.type }),
        });
      }
    });
    return mapped;
  };

  // Final network execution of api/storeOrder (called directly for online payments,
  // or after the Confirm Cash Order modal / 8s timer for COD)
  async function executeStoreOrder() {
    if (isSubmittingOrderRef.current) return;
    isSubmittingOrderRef.current = true;
    setShowCodConfirmModal(false);
    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const hasTrackedPlaceOrder = typeof window.__placeOrderTracked !== "undefined";
      if (!hasTrackedPlaceOrder && cartProducts && cartProducts.length > 0) {
        window.__placeOrderTracked = true;

        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: "add_payment_info",
          ecommerce: {
            currency: "AED",
            value: parseFloat(totalPrice || 0),
            payment_type: selectedOption,
            items: cartProducts
              .filter((item) => !item.is_gift)
              .map((item) => ({
                item_id: item.product_id?.toString(),
                item_name: item.product_name,
                price: parseFloat(item.price || 0),
                quantity: item.quantity || 1,
              })),
          },
        });

        if (typeof window.fbq === "function") {
          window.fbq("track", "AddPaymentInfo", {
            content_ids: cartProducts
              .filter((item) => !item.is_gift)
              .map((item) => item.product_id?.toString()),
            content_type: "product",
            value: parseFloat(totalPrice || 0),
            currency: "AED",
          });
        }
      }
    } catch {
      /* Tracking errors never block order submission */
    }

    const shippingPrice = freeShippingFlag ? 0.0 : parseFloat(shippingServiceCharges[0].price);
    const shippingPriceVat = (shippingPrice / 100) * vatTax.percentage;
    const finalPrice = parseFloat(
      (!freeShippingFlag
        ? parseFloat(shippingServiceCharges[0].price) +
          totalPrice +
          parseFloat(shippingServiceCharges[1].price) +
          (selectedOption === "cod" ? parseFloat(shippingServiceCharges[2].price) : 0.0)
        : totalPrice +
          parseFloat(shippingServiceCharges[1].price) +
          (selectedOption === "cod" ? parseFloat(shippingServiceCharges[2].price) : 0.0)
      ).toFixed(2)
    );
    const servicePrice = shippingServiceCharges[1].price;
    const servicePriceVat = (servicePrice / 100) * vatTax.percentage;
    const codPrice = selectedOption === "cod" ? shippingServiceCharges[2].price : 0.0;
    const codPriceVat = (codPrice / 100) * vatTax.percentage;
    let userJson = null;
    if (isLoggedIn) {
      try {
        userJson = JSON.parse(atob(localStorage.getItem("user")));
      } catch {}
    }

    const { shippingAdd, note, password, ...cleanFormData } = formData;
    const normalizedFormData = {
      ...cleanFormData,
      billingAddress: {
        ...cleanFormData.billingAddress,
        mobile: normalizeUaeMobile(cleanFormData.billingAddress.mobile),
      },
      shippingAddress: {
        ...cleanFormData.shippingAddress,
        mobile: cleanFormData.shippingAddress.mobile
          ? normalizeUaeMobile(cleanFormData.shippingAddress.mobile)
          : "",
      },
    };
    const primaryCollection =
      cartProducts.find((p) => p.collection_name)?.collection_name || null;

    const submittedProducts = mapProductsFromFormData(cartProducts);

    const additionalFields = {
      ...normalizedFormData,
      collection_name: primaryCollection,
      products: submittedProducts,
      payment_method: selectedOption,
      shippingPrice,
      shippingPriceVat,
      servicePrice,
      servicePriceVat,
      vatTax: vatTax.percentage,
      totalPrice,
      finalPrice,
      customer_id: isLoggedIn && userJson ? userJson.id : null,
      locale,
      couponCode,
      codPrice,
      codPriceVat,
      couponData,
    };

    try {
      const response = await apiClient("api/storeOrder", {
        method: "POST",
        body: JSON.stringify(additionalFields),
      });

      if (response.status === 401) {
        if (localStorage.getItem("user")) {
          localStorage.removeItem("user");
        }
        const errorMsg = isLoggedIn
          ? "Your session has expired. Please sign in again."
          : "Mobile verification expired. Please verify your number again.";
        setError(errorMsg);
        setTimeout(() => {
          window.location.reload();
        }, 2000);
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        if (
          selectedOption === "tabby" ||
          data.tabby_rejected ||
          data.payment_method === "tabby"
        ) {
          triggerTabbyCooldown(data.message || data.error);
        }
        throw new Error(
          data.message || data.error || "Could not place order. Please try again."
        );
      }

      if (data.message && data.message.split(" ")[0] === "Order") {
        setSuccess(data.message);
        setError(null);

        const isTruthyGift = (val) =>
          Boolean(
            val &&
              val !== "0" &&
              val !== 0 &&
              String(val).toLowerCase() !== "false"
          );

        const sanitizedProducts = data.products?.map((item, idx) => {
          const submittedItem =
            submittedProducts[idx] ||
            submittedProducts.find(
              (sp) =>
                String(sp.product_id) === String(item.product_id) &&
                Boolean(sp.is_gift) === isTruthyGift(item.is_gift)
            );
          return {
            ...item,
            is_gift: isTruthyGift(item.is_gift) || Boolean(submittedItem?.is_gift),
            type: submittedItem?.type || item.type,
          };
        });

        const orderCampaign =
          data.campaign ||
          cartProducts?.map((cp) => cp.campaign || cp.bogo_campaign).find(Boolean) ||
          null;

        setOrderDetails({
          ...data,
          campaign: orderCampaign,
          products: sanitizedProducts || data.products,
        });
        setFormData({
          shippingAddress: {
            first_name: "",
            last_name: "",
            mobile: "",
            email: "",
            country: "AE",
            area: "",
            building: "",
            emirates: "",
          },
          billingAddress: {
            first_name: "",
            last_name: "",
            mobile: "",
            email: "",
            country: "AE",
            area: "",
            building: "",
            emirates: "",
          },
          shippingAdd: false,
          note: "",
          password: "",
        });
        const orderCode = data.order_id || data.code;
        const queryParam = orderCode ? `?q=${btoa(orderCode)}` : "";
        setTimeout(
          () => router.push(`/${locale}/shop-order-payment-complete${queryParam}`),
          1000
        );
      } else if (data.message && data.message.split(" ")[0] === "Redirecting") {
        setSuccess(data.message);
        setError(null);
        router.push(data.redirect_url);
      } else if (data.qtyMessage) {
        setError(data.qtyMessage);
      } else if (data.discountMessage) {
        setError(data.discountMessage);
      } else if (data.couponMessage) {
        setError(data.couponMessage);
      } else if (data.duplicateOrderMessage) {
        setError(data.duplicateOrderMessage);
      } else if (data.priceMessage) {
        setError(data.priceMessage);
      } else if (data.collectionMessage) {
        setError(data.collectionMessage);
      } else if (data.focMessage) {
        setError(data.focMessage);
      } else if (data.bogoMessage) {
        setError(data.bogoMessage);
      } else {
        if (data.products) setError(data.products);
        if (data["billingAddress.first_name"]) setError(data["billingAddress.first_name"]);
        if (data["billingAddress.email"]) setError(data["billingAddress.email"]);
        if (data["billingAddress.mobile"]) setError(data["billingAddress.mobile"]);
        if (data["billingAddress.area"]) setError(data["billingAddress.area"]);
        if (data["billingAddress.building"]) setError(data["billingAddress.building"]);
        if (data["billingAddress.emirates"]) setError(data["billingAddress.emirates"]);
        setSuccess(null);
      }
    } catch (err) {
      if (selectedOption === "tabby") {
        triggerTabbyCooldown(err.message);
      }
      setError(err.message);
    } finally {
      setIsLoading(false);
      isSubmittingOrderRef.current = false;
    }
  }

  executeStoreOrderRef.current = executeStoreOrder;

  const verifyFocGateAndProceed = async () => {
    if (isCheckingFocRef.current) return;
    if (focFeatureRef.current?.verifyBeforePlaceOrder) {
      isCheckingFocRef.current = true;
      try {
        const focCheck = await focFeatureRef.current.verifyBeforePlaceOrder();
        if (!focCheck.canProceed) {
          setForceFocGiftPopup(true);
          toast.warn(
            isRtl
              ? "لديك هدية مجانية متاحة. يرجى اختيارها قبل إتمام الطلب."
              : "Select your free gift before placing your order.",
            {
              position: "bottom-right",
              autoClose: 6000,
              closeOnClick: false,
            }
          );
          return;
        }
        if (focCheck.cartMutated) {
          setResumeOrderAfterFoc(true);
          return;
        }
      } finally {
        isCheckingFocRef.current = false;
      }
    } else if (focGiftEligibility.isEligible && focGiftEligibility.giftsNeeded > 0) {
      setForceFocGiftPopup(true);
      toast.warn(
        isRtl
          ? "لديك هدية مجانية متاحة. يرجى اختيارها قبل إتمام الطلب."
          : "Select your free gift before placing your order.",
        {
          position: "bottom-right",
          autoClose: 6000,
          closeOnClick: false,
        }
      );
      return;
    }

    if (selectedOption === "cod") {
      setCodCountdown(COD_AUTO_CONFIRM_SECONDS);
      setShowCodConfirmModal(true);
      return;
    }

    executeStoreOrderRef.current?.();
  };

  useEffect(() => {
    if (!resumeAfterBogoGate) return;
    setResumeAfterBogoGate(false);
    verifyFocGateAndProceed();
  }, [resumeAfterBogoGate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!resumeOrderAfterFoc) return;
    setResumeOrderAfterFoc(false);

    if (selectedOption === "cod") {
      setCodCountdown(COD_AUTO_CONFIRM_SECONDS);
      setShowCodConfirmModal(true);
      return;
    }

    executeStoreOrderRef.current?.();
  }, [resumeOrderAfterFoc, selectedOption]);

  // Pre-submit validation & COD Modal Interceptor
  async function handleFormSubmit(event) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const billing = formData.billingAddress;
    const shipping = formData.shippingAddress;
    const newErrors = {};

    if (!billing.first_name.trim())
      newErrors.first_name = isRtl ? "الاسم الأول مطلوب" : "First name is required.";
    if (!billing.country.trim())
      newErrors.country = isRtl ? "الدولة مطلوبة" : "Country is required.";
    if (!billing.area.trim())
      newErrors.area = isRtl ? "المنطقة مطلوبة" : "Area is required.";
    if (!billing.building.trim())
      newErrors.building = isRtl ? "المبنى / الفيلا مطلوب" : "Building or villa is required.";
    if (!billing.emirates.trim())
      newErrors.emirates = isRtl ? "الإمارة مطلوبة" : "Emirate is required.";
    if (!billing.email.trim())
      newErrors.email = isRtl ? "البريد الإلكتروني مطلوب" : "Email is required.";
    if (!billing.mobile.trim()) {
      newErrors.mobile = isRtl ? "رقم الهاتف مطلوب" : "Mobile number is required.";
    } else if (!isValidUaeMobile(billing.mobile)) {
      newErrors.mobile = isRtl
        ? "أدخل رقم هاتف صحيح (501234567 أو 0501234567)"
        : "Enter a valid mobile number (501234567 or 0501234567).";
    }

    if (formData.shippingAdd) {
      if (!shipping.first_name.trim())
        newErrors.shipping_first_name = isRtl ? "الاسم الأول مطلوب" : "First name is required.";
      if (!shipping.area.trim())
        newErrors.shipping_area = isRtl ? "المنطقة مطلوبة" : "Area is required.";
      if (!shipping.building.trim())
        newErrors.shipping_building = isRtl ? "المبنى مطلوب" : "Building is required.";
      if (!shipping.emirates.trim())
        newErrors.shipping_emirates = isRtl ? "الإمارة مطلوبة" : "Emirate is required.";
      if (!shipping.email.trim())
        newErrors.shipping_email = isRtl ? "البريد الإلكتروني مطلوب" : "Email is required.";
      if (!shipping.mobile.trim() || !isValidUaeMobile(shipping.mobile))
        newErrors.shipping_mobile = isRtl ? "أدخل رقم هاتف صحيح" : "Enter a valid mobile number.";
    }

    if (createAccount && !isLoggedIn && !formData.password.trim()) {
      newErrors.password = isRtl ? "كلمة المرور مطلوبة" : "Password is required.";
    }

    if (!selectedOption) {
      newErrors.payment_method = isRtl
        ? "يرجى اختيار طريقة الدفع."
        : "Please select a payment method.";
    }

    if (!isLoggedIn && !isGuestBillingVerified) {
      newErrors.guest_otp = isRtl
        ? "يرجى تأكيد رقم الهاتف أولاً."
        : "Please verify your mobile number.";
    } else if (selectedOption && needsDeliveryOtpNow) {
      newErrors.delivery_otp =
        selectedOption === "cod"
          ? isRtl
            ? "يرجى تأكيد رقم الهاتف للدفع عند الاستلام."
            : "Verify your mobile number for cash on delivery."
          : isRtl
          ? "يرجى تأكيد رقم هاتف المستلم."
          : "Verify the recipient mobile number.";
    }

    if (!termsAccepted) {
      newErrors.terms = isRtl
        ? "يرجى الموافقة على الشروط والأحكام."
        : "Please agree to the terms and conditions.";
    }

    if (Object.keys(newErrors).length > 0) {
      setFieldErrors(newErrors);

      const errorKeys = Object.keys(newErrors);
      if (
        errorKeys.some((k) =>
          [
            "first_name",
            "area",
            "building",
            "emirates",
            "email",
            "mobile",
            "guest_otp",
            "password",
            "shipping_first_name",
            "shipping_area",
            "shipping_building",
            "shipping_emirates",
            "shipping_email",
            "shipping_mobile",
          ].includes(k)
        )
      ) {
        if (newErrors.guest_otp && errorKeys.length === 1) {
          focusGuestOtpSection();
        } else if (deliverySectionRef.current) {
          deliverySectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (newErrors.payment_method) {
        if (paymentSectionRef.current) {
          paymentSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else if (newErrors.delivery_otp) {
        focusDeliveryOtpSection();
      } else if (newErrors.terms && termsSectionRef.current) {
        termsSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      }

      toast.error(
        newErrors.payment_method ||
          newErrors.guest_otp ||
          newErrors.delivery_otp ||
          newErrors.terms ||
          (isRtl ? "يرجى مراجعة الحقول المطلوبة." : "Please check the required fields."),
        { position: "bottom-right", autoClose: 4000 }
      );
      return;
    }

    setFieldErrors({});

    // BOGO Gift-Pool Gate (verifies live gift stock & prompts if an unlocked BOGO gift hasn't been picked)
    if (isCheckingBogoRef.current) return;
    if (bogoFeatureRef.current?.verifyBeforePlaceOrder) {
      isCheckingBogoRef.current = true;
      try {
        const bogoCheck = await bogoFeatureRef.current.verifyBeforePlaceOrder();
        if (!bogoCheck.canProceed) {
          toast.warn(
            bogoCheck.reason === "oos"
              ? isRtl
                ? "نفد مخزون الهدية المختارة للتو. يرجى اختيار هدية مجانية بديلة."
                : "Your selected free gift just went out of stock. Please choose another free gift."
              : isRtl
              ? "لديك هدية مجانية متاحة ضمن العرض! يرجى اختيارها قبل إتمام الطلب."
              : "You unlocked a free gift! Please choose it before placing your order.",
            {
              position: "bottom-right",
              autoClose: 6000,
              closeOnClick: false,
            }
          );
          return;
        }
        if (bogoCheck.cartMutated) {
          setResumeAfterBogoGate(true);
          return;
        }
      } finally {
        isCheckingBogoRef.current = false;
      }
    }

    // Free Gift Gate (checked right after BOGO gate passes)
    await verifyFocGateAndProceed();
  }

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

  const shippingCost =
    !freeShippingFlag && shippingServiceCharges && shippingServiceCharges[0]
      ? parseFloat(shippingServiceCharges[0].price || 0)
      : 0;
  const serviceFee =
    shippingServiceCharges && shippingServiceCharges[1]
      ? parseFloat(shippingServiceCharges[1].price || 0)
      : 0;
  const codFeeAmount =
    shippingServiceCharges && shippingServiceCharges[2]
      ? parseFloat(shippingServiceCharges[2].price || 0)
      : 0;
  const codFee = selectedOption === "cod" ? codFeeAmount : 0;
  const finalOrderPrice = (totalPrice + shippingCost + serviceFee + codFee).toFixed(2);

  const vatRate = parseFloat(vatTax?.percentage || 0) / 100;
  const calculateVatForAmount = (amount) => amount - amount / (1 + vatRate);
  const totalVat = (
    calculateVatForAmount(totalPrice) +
    calculateVatForAmount(shippingCost) +
    calculateVatForAmount(serviceFee) +
    calculateVatForAmount(codFee)
  ).toFixed(2);

  const totalItemQty = cartProducts.reduce((sum, item) => sum + Number(item.quantity || 1), 0);

  const activeAddressTarget = formData.shippingAdd
    ? formData.shippingAddress
    : formData.billingAddress;
  const formattedDeliveryAddress = [
    activeAddressTarget.building,
    activeAddressTarget.area,
    activeAddressTarget.emirates,
    "UAE",
  ]
    .filter(Boolean)
    .join(", ");

  // Delivery / COD Inline OTP Panel (used inside COD card, or inside Shipping section when shippingAdd is active on online payment)
  const renderDeliveryOtpVault = (variant = "cod") => {
    const isCodVariant = variant === "cod";

    if (isDeliveryMobileVerified) {
      return (
        <div
          ref={deliveryOtpVaultRef}
          className={`${styles.otpVault} ${styles.otpVaultVerified} ${
            !isCodVariant ? styles.otpVaultStandalone : ""
          }`}
        >
          <div className={styles.otpVerifiedRow}>
            <p className={styles.otpVerifiedText}>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
              <span>
                {isRtl
                  ? `تم تأكيد الرقم (${normalizedDeliveryMobile})`
                  : `Mobile verified (${normalizedDeliveryMobile})`}
              </span>
            </p>

            {(isLoggedIn || formData.shippingAdd) && (
              <button
                type="button"
                className={styles.otpLinkBtn}
                onClick={() => {
                  setVerifiedMobiles((prev) =>
                    prev.filter((m) => m !== normalizedDeliveryMobile)
                  );
                  setDeliveryOtpStep("phone");
                  setDeliveryOtpCode("");
                  setDeliveryOtpSuccess(null);
                  setDeliveryOtpError(null);
                }}
              >
                {isRtl ? "تغيير" : "Change"}
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        ref={deliveryOtpVaultRef}
        className={`${styles.otpVault} ${!isCodVariant ? styles.otpVaultStandalone : ""}`}
      >
        <p className={styles.otpVaultTitle}>
          {isRtl ? "تأكيد رقم الهاتف" : "Verify mobile number"}
        </p>
        <p className={styles.otpVaultSub}>
          {deliveryOtpStep === "phone"
            ? isCodVariant
              ? isRtl
                ? "سنرسل رمز تحقق عبر واتساب لتأكيد رقم التوصيل للدفع عند الاستلام."
                : "We will send a verification code on WhatsApp to confirm the delivery number for cash on delivery."
              : isRtl
              ? "سنرسل رمز تحقق عبر واتساب لتأكيد رقم هاتف المستلم."
              : "We will send a verification code on WhatsApp to confirm the recipient's mobile number."
            : isRtl
            ? `أدخل رمز التحقق المرسل إلى +971 ${deliveryMobileRaw.replace(/^0/, "")}`
            : `Enter the verification code sent to +971 ${deliveryMobileRaw.replace(/^0/, "")}`}
        </p>

        {deliveryOtpStep === "phone" ? (
          <div className={styles.otpPhoneRow}>
            <div className={styles.phoneInputWrap} dir="ltr" style={{ flex: 1 }}>
              <span className={styles.phonePrefix}>+971</span>
              <input
                ref={deliveryOtpInputRef}
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={10}
                dir="ltr"
                enterKeyHint="send"
                autoComplete="tel-national"
                data-checkout-box="true"
                className={styles.phoneBareInput}
                placeholder="5XXXXXXXX / 05XXXXXXXX"
                value={deliveryMobileRaw}
                onChange={handleDeliveryMobileInlineChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSendDeliveryOtp(e, "whatsapp", false);
                  }
                }}
              />
            </div>
            <button
              type="button"
              className={styles.otpPrimaryBtn}
              disabled={deliveryOtpLoading}
              onClick={(e) => handleSendDeliveryOtp(e, "whatsapp", false)}
            >
              {deliveryOtpLoading
                ? isRtl
                  ? "جاري الإرسال..."
                  : "Sending..."
                : isRtl
                ? "إرسال الرمز"
                : "Send code"}
            </button>
          </div>
        ) : (
          <div className={styles.otpCodeEntryWrap}>
            <div className={styles.otpCodeInputRow}>
              <input
                ref={deliveryOtpInputRef}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                dir="ltr"
                enterKeyHint="done"
                autoComplete="one-time-code"
                maxLength={6}
                data-checkout-box="true"
                className={styles.otpCodeInput}
                placeholder={isRtl ? "رمز التحقق" : "Verification code"}
                value={deliveryOtpCode}
                onChange={(e) => {
                  setDeliveryOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setDeliveryOtpError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleVerifyDeliveryOtp(e);
                  }
                }}
              />
              <button
                type="button"
                className={styles.otpPrimaryBtn}
                disabled={deliveryOtpLoading}
                onClick={handleVerifyDeliveryOtp}
              >
                {deliveryOtpLoading
                  ? isRtl
                    ? "جاري التحقق..."
                    : "Verifying..."
                  : isRtl
                  ? "تأكيد"
                  : "Verify"}
              </button>
            </div>

            <div className={styles.otpChannelNotice}>
              <span>{getOtpSentChannelLabel(deliveryOtpChannel, locale)}</span>

              <div className={styles.otpMetaFooter}>
                <button
                  type="button"
                  className={styles.otpLinkBtn}
                  disabled={deliveryOtpLoading}
                  onClick={() => {
                    setDeliveryOtpStep("phone");
                    setDeliveryOtpError(null);
                    setDeliveryResendSeconds(0);
                  }}
                >
                  {isRtl ? "تعديل الرقم" : "Edit number"}
                </button>

                {deliveryResendSeconds > 0 ? (
                  <span>
                    {isRtl
                      ? `إعادة الإرسال بعد ${deliveryResendSeconds} ث`
                      : `Resend available in ${deliveryResendSeconds}s`}
                  </span>
                ) : (
                  <div className={styles.otpFallbackRow}>
                    <span>{isRtl ? "لم يصلك الرمز؟" : "Didn't receive it?"}</span>
                    <div className={styles.otpFallbackActions}>
                      {deliveryOtpChannel !== "whatsapp" && (
                        <button
                          type="button"
                          className={styles.otpLinkBtn}
                          disabled={deliveryOtpLoading}
                          onClick={(e) => handleSendDeliveryOtp(e, "whatsapp", true)}
                        >
                          {isRtl ? "إرسال عبر واتساب" : "Send on WhatsApp"}
                        </button>
                      )}
                      <button
                        type="button"
                        className={styles.otpLinkBtn}
                        disabled={deliveryOtpLoading}
                        onClick={(e) => handleSendDeliveryOtp(e, "sms", true)}
                      >
                        {isRtl ? "إرسال عبر SMS" : "Send via SMS"}
                      </button>
                      <button
                        type="button"
                        className={styles.otpLinkBtn}
                        disabled={deliveryOtpLoading}
                        onClick={(e) => handleSendDeliveryOtp(e, "both", true)}
                      >
                        {isRtl ? "إرسال عبر كليهما" : "Send on both"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {(deliveryOtpError || fieldErrors.delivery_otp) && (
          <div className={styles.otpAlertError}>
            {deliveryOtpError || fieldErrors.delivery_otp}
          </div>
        )}
        {!deliveryOtpError && deliveryOtpSuccess && (
          <div className={styles.otpAlertSuccess}>{deliveryOtpSuccess}</div>
        )}
      </div>
    );
  };

  return (
    <div className={styles.checkoutRoot} dir={isRtl ? "rtl" : "ltr"}>
      {cartProducts.length ? (
        <>
          <form
            ref={checkoutFormRef}
            onSubmit={handleFormSubmit}
            onKeyDown={handleCheckoutFormKeyDown}
            noValidate
          >
            <div className={styles.deliveryDelayNotice} role="status">
              <svg
                className={styles.deliveryDelayIcon}
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <p className={styles.deliveryDelayText}>
                {isRtl
                  ? "نظراً للإقبال الكبير، قد تستغرق معالجة الطلبات ومواعيد التوصيل وقتاً أطول قليلاً."
                  : "Due to overwhelming demand, order processing and delivery times may be slightly delayed."}
              </p>
            </div>

            <div className={styles.layoutGrid}>
              {/* 70% Desktop Main Column */}
              <div className={styles.mainCol}>
                {/* ── Section 1: Contact & Delivery (Curated Guest vs Logged-In Flows) ── */}
                <section
                  ref={deliverySectionRef}
                  className={`${styles.sectionCard} ${styles.deliveryBlock}`}
                >
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>
                      {isLoggedIn
                        ? isRtl
                          ? "عنوان التوصيل"
                          : "Delivery address"
                        : isRtl
                        ? "معلومات التواصل والتوصيل"
                        : "Contact & delivery"}
                    </h2>

                    {!isLoggedIn && (
                      <button
                        type="button"
                        onClick={() => openModalUserlogin("login")}
                        className={styles.headerLink}
                      >
                        {isRtl ? "لديك حساب؟ تسجيل الدخول" : "Already have an account? Sign in"}
                      </button>
                    )}
                  </div>

                  {/* FLOW B: LOGGED-IN USER */}
                  {isLoggedIn && (
                    <div>
                      {addressUpdateSuccess && (
                        <div className={styles.otpAlertSuccess} style={{ marginBottom: "0.75rem" }}>
                          {addressUpdateSuccess}
                        </div>
                      )}
                      {addressSaveError && !isAddingNewAddress && !isEditingAddress && (
                        <div className={styles.otpAlertError} style={{ marginBottom: "0.75rem" }}>
                          {addressSaveError}
                        </div>
                      )}

                      {Object.entries(fieldErrors)
                        .filter(
                          ([k, v]) =>
                            [
                              "first_name",
                              "area",
                              "building",
                              "emirates",
                              "email",
                              "mobile",
                            ].includes(k) && Boolean(v)
                        )
                        .map(([k, msg]) => (
                          <div
                            key={k}
                            className={styles.otpAlertError}
                            style={{ marginBottom: "0.5rem" }}
                          >
                            {msg}
                          </div>
                        ))}

                      {savedAddresses.length > 0 ? (
                        <div className={styles.addressGrid} role="radiogroup">
                          {savedAddresses.map((addr, idx) => {
                            const isSelected = selectedAddressId === addr.id;
                            return (
                              <div
                                key={addr.id}
                                role="radio"
                                aria-checked={isSelected}
                                tabIndex={0}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    selectSavedAddress(addr);
                                  }
                                }}
                                className={`${styles.addressCard} ${
                                  isSelected ? styles.addressCardSelected : ""
                                }`}
                                onClick={() => {
                                  selectSavedAddress(addr);
                                  setIsEditingAddress(false);
                                  setAddressSaveError(null);
                                }}
                              >
                                <div className={styles.addressCardTop}>
                                  <div className={styles.addressCardRadioRow}>
                                    <TickIndicator selected={isSelected} />
                                    <span className={styles.addressTypeBadge}>
                                      {idx === 0
                                        ? isRtl
                                          ? "المنزل"
                                          : "Home"
                                        : isRtl
                                        ? "آخر"
                                        : "Other"}
                                    </span>
                                    {addr.isDefault && (
                                      <span className={styles.primaryTag}>
                                        ({isRtl ? "الافتراضي" : "Default"})
                                      </span>
                                    )}
                                  </div>

                                  {isSelected && (
                                    <button
                                      type="button"
                                      className={styles.editAddrBtn}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setEditingAddressId(addr.id);
                                        setIsEditingAddress(true);
                                        setAddressSaveError(null);
                                        setNewAddressForm({
                                          area: addr.area || "",
                                          building: addr.building || "",
                                          emirates: addr.emirates || "",
                                        });
                                      }}
                                    >
                                      {isRtl ? "تعديل" : "Edit"}
                                    </button>
                                  )}
                                </div>

                                <p className={styles.addressCardName}>
                                  {addr.name || "-"}
                                  {addr.mobile && (
                                    <span className={styles.addressCardMeta}>{addr.mobile}</span>
                                  )}
                                </p>
                                <p className={styles.addressCardStreet}>
                                  {addr.building || "-"}, {addr.area || "-"}
                                  {addr.emirates ? `, ${addr.emirates}` : ""}, UAE
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className={styles.formGrid}>
                          <div className={styles.fieldGroup}>
                            <label htmlFor="li_area" className={styles.fieldLabel}>
                              <span>
                                {isRtl ? "المنطقة" : "Area / Mantaqa"}
                                <span className={styles.requiredStar}>*</span>
                              </span>
                            </label>
                            <input
                              id="li_area"
                              type="text"
                              name="billingAddress.area"
                              autoComplete="address-level2"
                              enterKeyHint="next"
                              data-checkout-box="true"
                              maxLength={15}
                              className={`${styles.inputControl} ${
                                fieldErrors.area ? styles.inputError : ""
                              }`}
                              placeholder={isRtl ? "جميرا" : "Jumeirah"}
                              value={formData.billingAddress.area}
                              onChange={handleChange}
                            />
                          </div>

                          <div className={styles.fieldGroup}>
                            <label htmlFor="li_building" className={styles.fieldLabel}>
                              <span>
                                {isRtl ? "المبنى / الفيلا / الشقة" : "Building / Villa / Apt"}
                                <span className={styles.requiredStar}>*</span>
                              </span>
                            </label>
                            <input
                              id="li_building"
                              type="text"
                              name="billingAddress.building"
                              autoComplete="street-address"
                              enterKeyHint="next"
                              data-checkout-box="true"
                              className={`${styles.inputControl} ${
                                fieldErrors.building ? styles.inputError : ""
                              }`}
                              placeholder={isRtl ? "اسم المبنى ورقم الشقة" : "Building and unit"}
                              value={formData.billingAddress.building}
                              onChange={handleChange}
                            />
                          </div>

                          <div className={styles.fieldGroup}>
                            <label htmlFor="li_emirates" className={styles.fieldLabel}>
                              <span>
                                {isRtl ? "الإمارة" : "Emirate"}
                                <span className={styles.requiredStar}>*</span>
                              </span>
                            </label>
                            <div className={styles.selectWrap}>
                              <select
                                id="li_emirates"
                                name="billingAddress.emirates"
                                autoComplete="address-level1"
                                data-checkout-box="true"
                                className={`${styles.selectControl} ${
                                  fieldErrors.emirates ? styles.inputError : ""
                                }`}
                                value={formData.billingAddress.emirates}
                                onChange={handleChange}
                              >
                                <option value="">
                                  {isRtl ? "اختر الإمارة" : "Select emirate"}
                                </option>
                                {EMIRATES_LIST.map((em) => (
                                  <option key={em} value={em}>
                                    {em}
                                  </option>
                                ))}
                              </select>
                              <span className={styles.selectChevron}>
                                <ChevronDownIcon />
                              </span>
                            </div>
                          </div>

                          <div className={styles.fieldGroup}>
                            <label htmlFor="li_mobile" className={styles.fieldLabel}>
                              <span>
                                {isRtl ? "رقم الهاتف" : "Mobile number"}
                                <span className={styles.requiredStar}>*</span>
                              </span>
                            </label>
                            <div className={styles.phoneInputWrap} dir="ltr">
                              <span className={styles.phonePrefix}>+971</span>
                              <input
                                id="li_mobile"
                                type="tel"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={10}
                                dir="ltr"
                                autoComplete="tel-national"
                                enterKeyHint="next"
                                data-checkout-box="true"
                                name="billingAddress.mobile"
                                className={styles.phoneBareInput}
                                placeholder="5XXXXXXXX / 05XXXXXXXX"
                                value={formData.billingAddress.mobile}
                                onChange={handleChange}
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      <div className={styles.addressActionsBar}>
                        {savedAddresses.length < 2 && (
                          <button
                            type="button"
                            className={styles.textActionBtn}
                            onClick={() => {
                              setIsAddingNewAddress(true);
                              setIsEditingAddress(false);
                              setAddressSaveError(null);
                              setNewAddressForm({ area: "", building: "", emirates: "" });
                            }}
                          >
                            {isRtl ? "+ إضافة عنوان جديد" : "+ Add address"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setAddressSaveError(null);
                            setManageDeleteTargetId(null);
                            setShowManageAddressesModal(true);
                          }}
                          className={`${styles.textActionBtn} ${styles.textActionSecondary}`}
                        >
                          {isRtl ? "إدارة العناوين" : "Manage addresses"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* FLOW A: GUEST USER — Step 1A Contact & Mobile OTP First -> Step 1B Address */}
                  {!isLoggedIn && (
                    <div>
                      <div className={styles.formGrid}>
                        <div className={styles.fieldGroup}>
                          <label htmlFor="checkout_first_name" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "الاسم الأول" : "First name"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="checkout_first_name"
                            type="text"
                            autoComplete="given-name"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="billingAddress.first_name"
                            className={`${styles.inputControl} ${
                              fieldErrors.first_name ? styles.inputError : ""
                            }`}
                            value={formData.billingAddress.first_name}
                            onChange={handleChange}
                            required
                          />
                          {fieldErrors.first_name && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.first_name}</p>
                          )}
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="checkout_last_name" className={styles.fieldLabel}>
                            <span>{isRtl ? "اسم العائلة" : "Last name"}</span>
                          </label>
                          <input
                            id="checkout_last_name"
                            type="text"
                            autoComplete="family-name"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="billingAddress.last_name"
                            className={styles.inputControl}
                            value={formData.billingAddress.last_name}
                            onChange={handleChange}
                          />
                        </div>

                        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                          <label htmlFor="checkout_email" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "البريد الإلكتروني" : "Email"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="checkout_email"
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="billingAddress.email"
                            className={`${styles.inputControl} ${
                              fieldErrors.email ? styles.inputError : ""
                            }`}
                            placeholder="name@example.com"
                            value={formData.billingAddress.email}
                            onChange={handleChange}
                            required
                          />
                          {fieldErrors.email && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.email}</p>
                          )}
                        </div>

                        {/* Upfront Mobile + OTP Verification (mints storeOrder JWT & unlocks Promo Codes) */}
                        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                          <label htmlFor="checkout_billing_mobile" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "رقم الهاتف المتحرك" : "Mobile number"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                            {isGuestBillingVerified && (
                              <span className={styles.verifiedInlineNote}>
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2.8"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="20 6 9 17 4 12" />
                                </svg>
                                <span>{isRtl ? "تم التحقق" : "Verified"}</span>
                              </span>
                            )}
                          </label>

                          <div className={styles.inlinePhoneVerifyRow}>
                            <div
                              className={`${styles.phoneInputWrap} ${
                                fieldErrors.mobile ? styles.inputError : ""
                              }`}
                              dir="ltr"
                              style={{ flex: 1 }}
                            >
                              <span className={styles.phonePrefix}>+971</span>
                              <input
                                ref={guestMobileInputRef}
                                id="checkout_billing_mobile"
                                type="tel"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                maxLength={10}
                                dir="ltr"
                                autoComplete="tel-national"
                                enterKeyHint={
                                  !isGuestBillingVerified &&
                                  guestOtpStep === "phone" &&
                                  formData.billingAddress.mobile.trim().length > 0
                                    ? "send"
                                    : "next"
                                }
                                data-checkout-box="true"
                                name="billingAddress.mobile"
                                className={styles.phoneBareInput}
                                placeholder="5XXXXXXXX / 05XXXXXXXX"
                                value={formData.billingAddress.mobile}
                                onChange={handleChange}
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "Enter" &&
                                    !isGuestBillingVerified &&
                                    guestOtpStep === "phone" &&
                                    formData.billingAddress.mobile.trim().length > 0
                                  ) {
                                    e.preventDefault();
                                    handleSendGuestOtp(e, "whatsapp", false);
                                  }
                                }}
                                required
                              />
                            </div>

                            {!isGuestBillingVerified && guestOtpStep === "phone" && (
                              <button
                                type="button"
                                className={styles.otpPrimaryBtn}
                                disabled={guestOtpLoading}
                                onClick={(e) => handleSendGuestOtp(e, "whatsapp", false)}
                              >
                                {guestOtpLoading
                                  ? isRtl
                                    ? "جاري الإرسال..."
                                    : "Sending..."
                                  : isRtl
                                  ? "إرسال رمز التحقق"
                                  : "Verify number"}
                              </button>
                            )}
                          </div>

                          {fieldErrors.mobile && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.mobile}</p>
                          )}

                          {!isGuestBillingVerified && guestOtpStep === "code" && (
                            <div className={`${styles.otpVault} ${styles.otpVaultStandalone}`}>
                              <p className={styles.otpVaultSub}>
                                {isRtl
                                  ? `أدخل رمز التحقق المرسل إلى +971 ${billingMobileRaw.replace(/^0/, "")}`
                                  : `Enter the verification code sent to +971 ${billingMobileRaw.replace(
                                      /^0/,
                                      ""
                                    )}`}
                              </p>
                              <div className={styles.otpCodeEntryWrap}>
                                <div className={styles.otpCodeInputRow}>
                                  <input
                                    ref={guestOtpInputRef}
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    dir="ltr"
                                    enterKeyHint="done"
                                    autoComplete="one-time-code"
                                    maxLength={6}
                                    data-checkout-box="true"
                                    className={styles.otpCodeInput}
                                    placeholder={isRtl ? "رمز التحقق" : "Verification code"}
                                    value={guestOtpCode}
                                    onChange={(e) => {
                                      setGuestOtpCode(
                                        e.target.value.replace(/\D/g, "").slice(0, 6)
                                      );
                                      setGuestOtpError(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleVerifyGuestOtp(e);
                                      }
                                    }}
                                  />
                                  <button
                                    type="button"
                                    className={styles.otpPrimaryBtn}
                                    disabled={guestOtpLoading}
                                    onClick={handleVerifyGuestOtp}
                                  >
                                    {guestOtpLoading
                                      ? isRtl
                                        ? "جاري التحقق..."
                                        : "Verifying..."
                                      : isRtl
                                      ? "تأكيد"
                                      : "Verify"}
                                  </button>
                                </div>

                                <div className={styles.otpChannelNotice}>
                                  <span>{getOtpSentChannelLabel(guestOtpChannel, locale)}</span>

                                  <div className={styles.otpMetaFooter}>
                                    {guestResendSeconds > 0 ? (
                                      <span>
                                        {isRtl
                                          ? `إعادة الإرسال بعد ${guestResendSeconds} ث`
                                          : `Resend available in ${guestResendSeconds}s`}
                                      </span>
                                    ) : (
                                      <div className={styles.otpFallbackRow}>
                                        <span>
                                          {isRtl ? "لم يصلك الرمز؟" : "Didn't receive it?"}
                                        </span>
                                        <div className={styles.otpFallbackActions}>
                                          {guestOtpChannel !== "whatsapp" && (
                                            <button
                                              type="button"
                                              className={styles.otpLinkBtn}
                                              disabled={guestOtpLoading}
                                              onClick={(e) =>
                                                handleSendGuestOtp(e, "whatsapp", true)
                                              }
                                            >
                                              {isRtl ? "إرسال عبر واتساب" : "Send on WhatsApp"}
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            className={styles.otpLinkBtn}
                                            disabled={guestOtpLoading}
                                            onClick={(e) =>
                                              handleSendGuestOtp(e, "sms", true)
                                            }
                                          >
                                            {isRtl ? "إرسال عبر SMS" : "Send via SMS"}
                                          </button>
                                          <button
                                            type="button"
                                            className={styles.otpLinkBtn}
                                            disabled={guestOtpLoading}
                                            onClick={(e) =>
                                              handleSendGuestOtp(e, "both", true)
                                            }
                                          >
                                            {isRtl ? "إرسال عبر كليهما" : "Send on both"}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {(guestOtpError || fieldErrors.guest_otp) && (
                            <div className={styles.otpAlertError}>
                              {guestOtpError || fieldErrors.guest_otp}
                            </div>
                          )}
                          {!guestOtpError && guestOtpSuccess && !isGuestBillingVerified && (
                            <div className={styles.otpAlertSuccess}>{guestOtpSuccess}</div>
                          )}
                        </div>
                      </div>

                      {/* Step 1B: Guest Delivery Address */}
                      <h3 className={styles.sectionSubheading}>
                        {isRtl ? "عنوان التوصيل" : "Delivery address"}
                      </h3>
                      <div className={styles.formGrid}>
                        <div className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>
                            <span>{isRtl ? "الدولة" : "Country"}</span>
                          </label>
                          <div className={styles.readonlyField}>
                            {isRtl ? "الإمارات العربية المتحدة" : "United Arab Emirates"}
                          </div>
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="billing_emirates" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "الإمارة" : "Emirate"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <div className={styles.selectWrap}>
                            <select
                              id="billing_emirates"
                              name="billingAddress.emirates"
                              autoComplete="address-level1"
                              data-checkout-box="true"
                              className={`${styles.selectControl} ${
                                fieldErrors.emirates ? styles.inputError : ""
                              }`}
                              value={formData.billingAddress.emirates}
                              onChange={handleChange}
                              required
                            >
                              <option value="">{isRtl ? "اختر الإمارة" : "Select emirate"}</option>
                              {EMIRATES_LIST.map((em) => (
                                <option key={em} value={em}>
                                  {em}
                                </option>
                              ))}
                            </select>
                            <span className={styles.selectChevron}>
                              <ChevronDownIcon />
                            </span>
                          </div>
                          {fieldErrors.emirates && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.emirates}</p>
                          )}
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="checkout_street_address" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "المنطقة" : "Area / Mantaqa"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                            <span className={styles.charCounter}>
                              {formData.billingAddress.area.length}/15
                            </span>
                          </label>
                          <input
                            id="checkout_street_address"
                            type="text"
                            autoComplete="address-level2"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="billingAddress.area"
                            maxLength={15}
                            className={`${styles.inputControl} ${
                              fieldErrors.area ? styles.inputError : ""
                            }`}
                            placeholder={isRtl ? "البرشاء" : "Al Barsha"}
                            value={formData.billingAddress.area}
                            onChange={handleChange}
                            required
                          />
                          {fieldErrors.area && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.area}</p>
                          )}
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="checkout_street_address_2" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "المبنى / الفيلا / الشقة" : "Building / Villa / Apartment"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="checkout_street_address_2"
                            type="text"
                            autoComplete="street-address"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="billingAddress.building"
                            className={`${styles.inputControl} ${
                              fieldErrors.building ? styles.inputError : ""
                            }`}
                            placeholder={isRtl ? "اسم المبنى ورقم الشقة" : "Building and unit"}
                            value={formData.billingAddress.building}
                            onChange={handleChange}
                            required
                          />
                          {fieldErrors.building && (
                            <p className={styles.fieldErrorMsg}>{fieldErrors.building}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className={styles.toggleRow}>
                    {!isLoggedIn && (
                      <label className={styles.checkLabel} htmlFor="create_account">
                        <input
                          id="create_account"
                          type="checkbox"
                          className={styles.checkInput}
                          checked={createAccount}
                          onChange={() => {
                            const willCreate = !createAccount;
                            setCreateAccount(willCreate);
                            if (willCreate) {
                              setTimeout(() => {
                                document.getElementById("account_password")?.focus();
                              }, 60);
                            }
                          }}
                        />
                        <span>{isRtl ? "إنشاء حساب" : "Create an account"}</span>
                      </label>
                    )}

                    <label className={styles.checkLabel} htmlFor="ship_different_address">
                      <input
                        id="ship_different_address"
                        type="checkbox"
                        className={styles.checkInput}
                        checked={formData.shippingAdd}
                        onChange={handleCheckboxChange}
                      />
                      <span>
                        {isRtl ? "الشحن إلى عنوان مختلف" : "Ship to a different address"}
                      </span>
                    </label>
                  </div>

                  {createAccount && !isLoggedIn && (
                    <div className={styles.subAccordion}>
                      <div className={styles.fieldGroup}>
                        <label htmlFor="account_password" className={styles.fieldLabel}>
                          <span>
                            {isRtl ? "كلمة المرور" : "Password"}
                            <span className={styles.requiredStar}>*</span>
                          </span>
                        </label>
                        <input
                          id="account_password"
                          type="password"
                          autoComplete="new-password"
                          enterKeyHint="next"
                          data-checkout-box="true"
                          name="password"
                          className={`${styles.inputControl} ${
                            fieldErrors.password ? styles.inputError : ""
                          }`}
                          value={formData.password}
                          onChange={handleChange}
                          required
                        />
                        {fieldErrors.password && (
                          <p className={styles.fieldErrorMsg}>{fieldErrors.password}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {formData.shippingAdd && (
                    <div className={styles.subAccordion}>
                      <h3 className={styles.subAccordionTitle}>
                        {isRtl ? "عنوان المستلم" : "Recipient shipping address"}
                      </h3>
                      <div className={styles.formGrid}>
                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_first_name" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "الاسم الأول" : "First name"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="shipping_first_name"
                            type="text"
                            autoComplete="shipping given-name"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="shippingAddress.first_name"
                            className={`${styles.inputControl} ${
                              fieldErrors.shipping_first_name ? styles.inputError : ""
                            }`}
                            value={formData.shippingAddress.first_name}
                            onChange={handleChange}
                            required
                          />
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_last_name" className={styles.fieldLabel}>
                            <span>{isRtl ? "اسم العائلة" : "Last name"}</span>
                          </label>
                          <input
                            id="shipping_last_name"
                            type="text"
                            autoComplete="shipping family-name"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="shippingAddress.last_name"
                            className={styles.inputControl}
                            value={formData.shippingAddress.last_name}
                            onChange={handleChange}
                          />
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_area" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "المنطقة" : "Area / Mantaqa"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="shipping_area"
                            type="text"
                            autoComplete="shipping address-level2"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="shippingAddress.area"
                            maxLength={15}
                            className={`${styles.inputControl} ${
                              fieldErrors.shipping_area ? styles.inputError : ""
                            }`}
                            value={formData.shippingAddress.area}
                            onChange={handleChange}
                            required
                          />
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_building" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "المبنى / الفيلا / الشقة" : "Building / Villa / Apartment"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="shipping_building"
                            type="text"
                            autoComplete="shipping street-address"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="shippingAddress.building"
                            className={`${styles.inputControl} ${
                              fieldErrors.shipping_building ? styles.inputError : ""
                            }`}
                            value={formData.shippingAddress.building}
                            onChange={handleChange}
                            required
                          />
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_emirates" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "الإمارة" : "Emirate"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <div className={styles.selectWrap}>
                            <select
                              id="shipping_emirates"
                              name="shippingAddress.emirates"
                              autoComplete="shipping address-level1"
                              data-checkout-box="true"
                              className={`${styles.selectControl} ${
                                fieldErrors.shipping_emirates ? styles.inputError : ""
                              }`}
                              value={formData.shippingAddress.emirates}
                              onChange={handleChange}
                              required
                            >
                              <option value="">{isRtl ? "اختر الإمارة" : "Select emirate"}</option>
                              {EMIRATES_LIST.map((em) => (
                                <option key={em} value={em}>
                                  {em}
                                </option>
                              ))}
                            </select>
                            <span className={styles.selectChevron}>
                              <ChevronDownIcon />
                            </span>
                          </div>
                        </div>

                        <div className={styles.fieldGroup}>
                          <label htmlFor="shipping_mobile" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "رقم هاتف المستلم" : "Recipient mobile"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <div
                            className={`${styles.phoneInputWrap} ${
                              fieldErrors.shipping_mobile ? styles.inputError : ""
                            }`}
                            dir="ltr"
                          >
                            <span className={styles.phonePrefix}>+971</span>
                            <input
                              id="shipping_mobile"
                              type="tel"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={10}
                              dir="ltr"
                              autoComplete="shipping tel-national"
                              enterKeyHint="next"
                              data-checkout-box="true"
                              name="shippingAddress.mobile"
                              className={styles.phoneBareInput}
                              placeholder="5XXXXXXXX / 05XXXXXXXX"
                              value={formData.shippingAddress.mobile}
                              onChange={handleChange}
                              required
                            />
                          </div>
                        </div>

                        <div className={`${styles.fieldGroup} ${styles.fieldFull}`}>
                          <label htmlFor="shipping_email" className={styles.fieldLabel}>
                            <span>
                              {isRtl ? "البريد الإلكتروني للمستلم" : "Recipient email"}
                              <span className={styles.requiredStar}>*</span>
                            </span>
                          </label>
                          <input
                            id="shipping_email"
                            type="email"
                            inputMode="email"
                            autoComplete="shipping email"
                            enterKeyHint="next"
                            data-checkout-box="true"
                            name="shippingAddress.email"
                            className={`${styles.inputControl} ${
                              fieldErrors.shipping_email ? styles.inputError : ""
                            }`}
                            value={formData.shippingAddress.email}
                            onChange={handleChange}
                            required
                          />
                        </div>

                        {selectedOption !== "cod" && (
                          <div className={styles.fieldFull}>
                            {renderDeliveryOtpVault("standalone")}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

                {/* ── Section 2: Complete Your Order Upsell ── */}
                <div className={styles.upsellBlock}>
                  <CompleteOrderSlider />
                </div>

                {/* ── Section 3: Payment Method (Starts Unselected · Tick-Mark ✓ UI) ── */}
                <section
                  ref={paymentSectionRef}
                  className={`${styles.sectionCard} ${styles.paymentBlock} ${
                    fieldErrors.payment_method ? styles.sectionCardError : ""
                  }`}
                >
                  <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>{isRtl ? "طريقة الدفع" : "Payment"}</h2>
                    {!selectedOption && (
                      <p className={styles.paymentPromptHint}>
                        {isRtl ? "يرجى اختيار طريقة الدفع" : "Choose a payment option"}
                      </p>
                    )}
                  </div>

                  {fieldErrors.payment_method && (
                    <div className={styles.otpAlertError} style={{ marginBottom: "0.75rem" }}>
                      {fieldErrors.payment_method}
                    </div>
                  )}

                  <div className={styles.paymentList}>
                    {/* Credit / Debit Card / Apple Pay */}
                    <div
                      className={`${styles.paymentCard} ${
                        selectedOption === "paytabs" ? styles.paymentCardActive : ""
                      }`}
                    >
                      <label
                        className={styles.paymentHeaderLabel}
                        htmlFor="checkout_payment_method_paytabs"
                      >
                        <input
                          className={styles.srOnlyRadio}
                          type="radio"
                          name="checkout_payment_method"
                          id="checkout_payment_method_paytabs"
                          value="paytabs"
                          checked={selectedOption === "paytabs"}
                          onChange={handleRadioChange}
                        />
                        <div className={styles.paymentHeaderLeft}>
                          <TickIndicator selected={selectedOption === "paytabs"} />
                          <div className={styles.paymentInfo}>
                            <span className={styles.paymentTitle}>
                              {isRtl
                                ? "بطاقة ائتمان أو خصم مباشر"
                                : "Credit or debit card"}
                            </span>
                            <div className={styles.paymentLogos}>
                              <svg
                                xmlns="http://www.w3.org/2000/svg"
                                width="56"
                                height="16"
                                viewBox="0 0 77 16"
                                aria-label="Visa and Mastercard"
                              >
                                <g transform="translate(-523 -415)">
                                  <rect
                                    style={{ fill: "#fff", opacity: 0 }}
                                    width="77"
                                    height="16"
                                    transform="translate(523 415)"
                                  />
                                  <path
                                    style={{ fill: "#2a2a6c" }}
                                    d="M70.75,432.369l-5.76,13.746H61.23L58.4,435.145a1.522,1.522,0,0,0-.847-1.21,15.018,15.018,0,0,0-3.509-1.167l.087-.4h6.049a1.657,1.657,0,0,1,1.64,1.4l1.5,7.955,3.7-9.357H70.75m14.727,9.256c.017-3.625-5.017-3.823-4.98-5.446.009-.494.479-1.019,1.507-1.151a6.719,6.719,0,0,1,3.507.612l.624-2.912a9.55,9.55,0,0,0-3.325-.609c-3.515,0-5.989,1.869-6.009,4.543-.023,1.978,1.765,3.082,3.113,3.741,1.385.674,1.847,1.1,1.842,1.708-.008.923-1.1,1.325-2.126,1.344a7.433,7.433,0,0,1-3.654-.869l-.644,3.014a10.87,10.87,0,0,0,3.956.731c3.735,0,6.178-1.849,6.19-4.707m9.28,4.49h3.29l-2.87-13.746H92.14a1.624,1.624,0,0,0-1.514,1.007l-5.332,12.739h3.732l.741-2.053H94.33Zm-3.967-4.87,1.872-5.161,1.077,5.161Zm-14.959-8.875L72.89,446.114H69.334l2.942-13.746Z"
                                    transform="translate(470.495 -16.119)"
                                  />
                                  <g transform="translate(1.466 -18.353)">
                                    <rect
                                      style={{ fill: "#ff5f00" }}
                                      width="6.84"
                                      height="11.172"
                                      transform="translate(581.019 435.873)"
                                    />
                                    <path
                                      style={{ fill: "#eb001b" }}
                                      d="M16.226,14.558A7.093,7.093,0,0,1,18.94,8.973a7.1,7.1,0,1,0,0,11.172,7.093,7.093,0,0,1-2.714-5.587Z"
                                      transform="translate(565.497 426.902)"
                                    />
                                    <path
                                      style={{ fill: "#f79e1b" }}
                                      d="M77.186,14.547a7.1,7.1,0,0,1-11.5,5.585,7.1,7.1,0,0,0,0-11.172,7.1,7.1,0,0,1,11.5,5.585Z"
                                      transform="translate(518.747 426.913)"
                                    />
                                  </g>
                                </g>
                              </svg>
                              <Image
                                src="/assets/images/paytabs-svg/UnionPay_logo.png"
                                alt="Union Pay"
                                width={42}
                                height={16}
                              />
                              <Image
                                src="/assets/images/paytabs-svg/Apple_Pay_logo.png"
                                alt="Apple Pay"
                                width={42}
                                height={16}
                              />
                              <Image
                                src="/assets/images/paytabs-svg/Samsung_Pay_Logo.png"
                                alt="Samsung Pay"
                                width={44}
                                height={16}
                              />
                            </div>
                          </div>
                        </div>
                      </label>
                    </div>

                    {/* Tamara */}
                    <div
                      className={`${styles.paymentCard} ${
                        selectedOption === "tamara" ? styles.paymentCardActive : ""
                      }`}
                    >
                      <label
                        className={styles.paymentHeaderLabel}
                        htmlFor="checkout_payment_method_tamara"
                      >
                        <input
                          className={styles.srOnlyRadio}
                          type="radio"
                          name="checkout_payment_method"
                          id="checkout_payment_method_tamara"
                          value="tamara"
                          checked={selectedOption === "tamara"}
                          onChange={handleRadioChange}
                        />
                        <div className={styles.paymentHeaderLeft}>
                          <TickIndicator selected={selectedOption === "tamara"} />
                          <div className={styles.paymentInfo}>
                            <div className={styles.paymentTitleRow}>
                              <span className={styles.paymentTitle}>
                                {isRtl ? "تمارا" : "Tamara"}
                              </span>
                              <TamaraWidget inlineType="4" inlineVariant="text" />
                            </div>
                            <p className={styles.paymentDesc}>
                              {isRtl
                                ? "قسّم فاتورتك على 4 دفعات بدون فوائد."
                                : "Split into 4 interest-free payments."}
                            </p>
                          </div>
                        </div>
                      </label>
                    </div>

                    {/* Tabby */}
                    <div
                      className={`${styles.paymentCard} ${
                        selectedOption === "tabby" ? styles.paymentCardActive : ""
                      } ${tabbyRemainingSeconds > 0 ? styles.paymentCardDisabled : ""}`}
                      onClick={() => {
                        if (tabbyRemainingSeconds > 0) {
                          toast.warn(
                            isRtl
                              ? `خدمة تابي متوقفة مؤقتاً (${formatTabbyCountdown(tabbyRemainingSeconds)}). يرجى اختيار طريقة دفع أخرى.`
                              : `Tabby is paused (${formatTabbyCountdown(tabbyRemainingSeconds)} left). Please select another payment method.`,
                            { position: "bottom-right", autoClose: 4000 }
                          );
                        }
                      }}
                    >
                      <label
                        className={styles.paymentHeaderLabel}
                        htmlFor="checkout_payment_method_tabby"
                      >
                        <input
                          className={styles.srOnlyRadio}
                          type="radio"
                          name="checkout_payment_method"
                          id="checkout_payment_method_tabby"
                          value="tabby"
                          checked={selectedOption === "tabby"}
                          onChange={handleRadioChange}
                          disabled={tabbyRemainingSeconds > 0}
                        />
                        <div className={styles.paymentHeaderLeft}>
                          <TickIndicator selected={selectedOption === "tabby"} />
                          <div className={styles.paymentInfo}>
                            <div className={styles.paymentTitleRow}>
                              <Image
                                src="/assets/images/paymentGateway/Tabby.png"
                                width={52}
                                height={20}
                                alt="Tabby"
                              />
                              <span className={styles.paymentTitle}>{t("CheckoutTitle")}</span>
                              {tabbyRemainingSeconds > 0 && (
                                <span className={styles.tabbyPausedNote}>
                                  ({formatTabbyCountdown(tabbyRemainingSeconds)})
                                </span>
                              )}
                            </div>
                            <p className={styles.paymentDesc}>
                              {tabbyRemainingSeconds > 0
                                ? isRtl
                                  ? "متوقفة مؤقتاً لمدة 10 دقائق. يرجى اختيار طريقة دفع أخرى."
                                  : "Paused for 10 minutes. Select another payment method to complete your order now."
                                : t("CheckoutDescription")}
                            </p>
                          </div>
                        </div>
                      </label>

                      {selectedOption === "tabby" && tabbyRemainingSeconds === 0 && (
                        <div className={styles.tabbyExpandWrap}>
                          <div id="tabbyCard" />
                        </div>
                      )}
                    </div>

                    {/* Cash on Delivery (placed last so online methods come first, + Inline OTP Vault) */}
                    {!hasPreBookItem && (
                      <div
                        className={`${styles.paymentCard} ${
                          selectedOption === "cod" ? styles.paymentCardActive : ""
                        }`}
                      >
                        <label
                          className={styles.paymentHeaderLabel}
                          htmlFor="checkout_payment_method_cod"
                        >
                          <input
                            className={styles.srOnlyRadio}
                            type="radio"
                            name="checkout_payment_method"
                            id="checkout_payment_method_cod"
                            value="cod"
                            checked={selectedOption === "cod"}
                            onChange={handleRadioChange}
                          />
                          <div className={styles.paymentHeaderLeft}>
                            <TickIndicator selected={selectedOption === "cod"} />
                            <div className={styles.paymentInfo}>
                              <span className={styles.paymentTitle}>
                                {isRtl ? "الدفع عند الاستلام" : "Cash on delivery"}
                              </span>
                              <p className={styles.paymentDesc}>
                                {isRtl
                                  ? "الدفع نقداً عند التوصيل. لا يمكن إلغاء طلبات الدفع عند الاستلام بعد تأكيدها."
                                  : "Pay in cash upon delivery. Cash orders cannot be cancelled once placed."}
                              </p>
                            </div>
                          </div>

                          {codFeeAmount > 0 && (
                            <span className={styles.paymentRightMeta}>
                              +{codFeeAmount} {currency.symbol}
                            </span>
                          )}
                        </label>

                        {selectedOption === "cod" && renderDeliveryOtpVault("cod")}
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {/* 30% Sticky Desktop Column */}
              <aside className={styles.asideCol}>
                {/* Order Summary & Promotional Gift Pickers (BOGO stacked above Free Samples) */}
                <div className={styles.summaryBlock}>
                  <BogoProgress
                    hiddenUnlockedCampaigns={overlappingBogoCampaigns}
                    hideGiftPickerCta={true}
                    variant="foc"
                  />

                  <BogoFeature
                    ref={bogoFeatureRef}
                    autoPopup={true}
                    onOverlappingCampaignsChange={setOverlappingBogoCampaigns}
                    onBogoAutoPopupGateChange={setAllowFocAutoPopup}
                    onProceedOrder={() => setResumeAfterBogoGate(true)}
                  />

                  <FreeGiftFeature
                    ref={focFeatureRef}
                    couponData={couponData}
                    autoPopup={allowFocAutoPopup}
                    forcedOpen={forceFocGiftPopup}
                    onForcedClose={() => setForceFocGiftPopup(false)}
                    onProceedOrder={() => {
                      setForceFocGiftPopup(false);
                      setResumeOrderAfterFoc(true);
                    }}
                    onEligibilityChange={setFocGiftEligibility}
                  />

                  <div className={styles.summaryCard}>
                    <button
                      type="button"
                      className={`${styles.summaryToggleBtn} ${
                        isOrderSummaryOpen ? styles.summaryToggleBtnExpanded : ""
                      }`}
                      onClick={() => setIsOrderSummaryOpen((prev) => !prev)}
                      aria-expanded={isOrderSummaryOpen}
                    >
                      <div className={styles.summaryToggleLeft}>
                        <span className={styles.summaryToggleTitle}>
                          {isRtl ? "ملخص الطلب" : "Order summary"}
                        </span>
                        <span className={styles.summaryCountText}>({totalItemQty})</span>
                        <span
                          className={`${styles.summaryChevron} ${
                            isOrderSummaryOpen ? styles.summaryChevronOpen : ""
                          }`}
                        >
                          <ChevronDownIcon />
                        </span>
                      </div>

                      <span className={styles.summaryTogglePrice}>
                        {finalOrderPrice} {currency.symbol}
                      </span>
                    </button>

                    <div
                      className={`${styles.summaryBody} ${
                        isOrderSummaryOpen ? styles.summaryBodyOpen : ""
                      }`}
                    >
                      <div className={styles.summaryItemList}>
                        {cartProducts.map((elm, i) => (
                          <div key={`${elm.product_id}-${i}`} className={styles.summaryItemRow}>
                            <div className={styles.summaryThumbWrap}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getCartItemImage(elm)}
                                alt={he.decode(elm.product_name || "Product")}
                                className={styles.summaryThumbImg}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = "/assets/images/ahmed-favicon.png";
                                }}
                              />
                              <span className={styles.summaryQtyBubble}>{elm.quantity}</span>
                            </div>

                            <div className={styles.summaryItemDetails}>
                              <p className={styles.summaryItemName}>
                                {he.decode(elm.product_name || "")}
                              </p>
                            </div>

                            {renderSummaryItemPrice(elm)}
                          </div>
                        ))}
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
                              {shippingServiceCharges[0]?.price} {currency.symbol}
                            </span>
                          )}
                        </div>

                        <div className={styles.ledgerRow}>
                          <span>{isRtl ? "رسوم الخدمة" : "Service fee"}</span>
                          <span className={styles.ledgerValue}>
                            {shippingServiceCharges[1]?.price} {currency.symbol}
                          </span>
                        </div>

                        {selectedOption === "cod" && (
                          <div className={styles.ledgerRow}>
                            <span>
                              {isRtl ? "رسوم الدفع عند الاستلام" : "Cash on delivery fee"}
                            </span>
                            <span className={styles.ledgerValue}>
                              {shippingServiceCharges[2]?.price} {currency.symbol}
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
                              {finalOrderPrice} {currency.symbol}
                            </span>
                            <span className={styles.ledgerVatNote}>
                              {isRtl
                                ? `شامل ضريبة القيمة المضافة (${totalVat} ${currency.symbol})`
                                : `Includes ${totalVat} ${currency.symbol} VAT`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className={styles.tamaraSummaryWrap}>
                        <TamaraWidget
                          amount={finalOrderPrice}
                          inlineType="2"
                          inlineVariant="outlined"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Promo Code (Security-Gated for Unverified Guests) */}
                <div className={`${styles.couponCard} ${styles.couponBlock}`}>
                  <div className={styles.couponTopRow}>
                    <span className={styles.couponHeading}>
                      {isRtl ? "رمز الخصم" : "Promo code"}
                    </span>

                    {isPromoUnlocked && (
                      <button
                        type="button"
                        className={styles.viewOffersBtn}
                        onClick={() => setShowCouponModal(true)}
                      >
                        {isRtl ? "العروض المتاحة" : "Available offers"}
                        {coupons.length > 0 ? ` (${coupons.length})` : ""}
                      </button>
                    )}
                  </div>

                  {!isPromoUnlocked ? (
                    <div className={styles.couponLockedBox}>
                      <span>
                        {isRtl
                          ? "أكد رقم هاتفك لعرض أو استخدام رموز الخصم."
                          : "Verify your mobile number to view or apply promo codes."}
                      </span>
                      <button
                        type="button"
                        className={styles.viewOffersBtn}
                        onClick={focusGuestOtpSection}
                      >
                        {isRtl ? "تأكيد الرقم" : "Verify"}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className={styles.couponInputRow}>
                        <input
                          type="text"
                          name="coupon_code"
                          enterKeyHint="send"
                          className={styles.couponInput}
                          placeholder={isRtl ? "أدخل الرمز" : "Code"}
                          value={couponCode}
                          onChange={handleCouponChange}
                          disabled={!!couponData}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              if (!couponData) applyCoupon(e);
                            }
                          }}
                        />
                        {!couponData ? (
                          <button
                            type="button"
                            className={styles.couponApplyBtn}
                            onClick={applyCoupon}
                          >
                            {isRtl ? "تطبيق" : "Apply"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={styles.couponRemoveBtn}
                            onClick={removeCoupon}
                          >
                            {isRtl ? "إزالة" : "Remove"}
                          </button>
                        )}
                      </div>

                      {couponError && <div className={styles.otpAlertError}>{couponError}</div>}
                      {couponSuccess && (
                        <div className={styles.otpAlertSuccess}>{couponSuccess}</div>
                      )}
                    </>
                  )}

                  {!isLoggedIn && !couponData && (
                    <div className={styles.welcomeBonusBox}>
                      <span>
                        {isRtl ? (
                          <>
                            يحصل العملاء الجدد على{" "}
                            <span className={styles.welcomeBonusHighlight}>
                              خصم ترحيبي 10%
                            </span>{" "}
                            عند تسجيل الدخول.
                          </>
                        ) : (
                          <>
                            New users get a{" "}
                            <span className={styles.welcomeBonusHighlight}>
                              10% welcome bonus
                            </span>{" "}
                            when signed in.
                          </>
                        )}
                      </span>
                      <div className={styles.welcomeBonusLinks}>
                        <button
                          type="button"
                          onClick={() => openModalUserlogin("login")}
                          className={styles.welcomeBonusLink}
                        >
                          {isRtl ? "تسجيل الدخول" : "Log in"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openModalUserlogin("register")}
                          className={styles.welcomeBonusLink}
                        >
                          {isRtl ? "إنشاء حساب" : "Sign up"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Consent & Submit */}
                <div
                  ref={termsSectionRef}
                  className={`${styles.submitCard} ${styles.submitBlock}`}
                >
                  <p className={styles.policyCopy}>
                    {isRtl
                      ? "تُستخدم بياناتك الشخصية لمعالجة طلبك وفقاً لـ "
                      : "Your personal data is used to process your order as described in our "}
                    <button
                      type="button"
                      className={styles.policyLink}
                      onClick={() => setActivePolicyModal("privacy")}
                    >
                      {isRtl ? "سياسة الخصوصية." : "privacy policy."}
                    </button>
                  </p>

                  <label className={styles.termsRow} htmlFor="terms-agreement">
                    <input
                      id="terms-agreement"
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => {
                        setTermsAccepted(e.target.checked);
                        if (fieldErrors.terms) {
                          setFieldErrors((prev) => ({ ...prev, terms: undefined }));
                        }
                      }}
                      className={styles.checkInput}
                      style={{ marginTop: "2px" }}
                    />
                    <span className={styles.termsLabel}>
                      {isRtl ? "أوافق على " : "I agree to the "}
                      <button
                        type="button"
                        className={styles.policyLink}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setActivePolicyModal("terms");
                        }}
                      >
                        {isRtl ? "الشروط والأحكام" : "terms and conditions"}
                      </button>
                      <span className={styles.requiredStar}>*</span>
                    </span>
                  </label>
                  {fieldErrors.terms && (
                    <p className={styles.fieldErrorMsg} style={{ marginTop: "-0.5rem" }}>
                      {fieldErrors.terms}
                    </p>
                  )}

                  {error && <div className={styles.orderAlertError}>{error}</div>}
                  {success && <div className={styles.orderAlertSuccess}>{success}</div>}

                  <div className={styles.ctaDock}>
                    {!selectedOption ? (
                      <button
                        type="button"
                        className={styles.stepHelperBtn}
                        onClick={() => {
                          if (paymentSectionRef.current) {
                            paymentSectionRef.current.scrollIntoView({
                              behavior: "smooth",
                              block: "center",
                            });
                          }
                        }}
                      >
                        {isRtl ? "اختر طريقة الدفع للمتابعة" : "Select a payment method above"}
                      </button>
                    ) : isOtpBlocking ? (
                      <button
                        type="button"
                        className={styles.stepHelperBtn}
                        onClick={() => {
                          if (!isLoggedIn && !isGuestBillingVerified) {
                            focusGuestOtpSection();
                          } else {
                            focusDeliveryOtpSection();
                          }
                        }}
                      >
                        {selectedOption === "cod"
                          ? isRtl
                            ? "أكد رقم الهاتف لإتمام طلب الدفع عند الاستلام"
                            : "Verify your mobile number for cash on delivery"
                          : isRtl
                          ? "أكد رقم الهاتف للمتابعة"
                          : "Verify your mobile number to continue"}
                      </button>
                    ) : null}

                    <div className={styles.ctaDockRow}>
                      <div className={styles.ctaDockMobilePrice}>
                        <span className={styles.ctaDockPriceLabel}>
                          {isRtl ? "الإجمالي" : "Total"}
                        </span>
                        <span className={styles.ctaDockPriceValue}>
                          {finalOrderPrice} {currency.symbol}
                        </span>
                      </div>

                      <button
                        type="submit"
                        className={styles.placeOrderBtn}
                        disabled={isLoading}
                      >
                        {isLoading
                          ? isRtl
                            ? "جاري التنفيذ..."
                            : "Processing..."
                          : !selectedOption
                          ? isRtl
                            ? "اختر طريقة الدفع"
                            : "Select payment method"
                          : selectedOption === "cod"
                          ? isRtl
                            ? "مراجعة طلب الدفع عند الاستلام"
                            : "Review cash order"
                          : isRtl
                          ? "تأكيد الطلب"
                          : "Place order"}
                      </button>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </form>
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

      {/* ── Confirm Cash Order Blocker Modal (with 8s Auto-Approve Progress Button) ── */}
      {showCodConfirmModal && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!isLoading) setShowCodConfirmModal(false);
          }}
        >
          <div
            className={styles.modalSheet}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cod-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 id="cod-confirm-title" className={styles.modalTitle}>
                {isRtl ? "تأكيد طلب الدفع عند الاستلام" : "Confirm cash on delivery"}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label={isRtl ? "إغلاق" : "Close"}
                onClick={() => setShowCodConfirmModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            <div className={styles.codSummaryBox}>
              <div className={styles.codSummaryRow}>
                <span>{isRtl ? "المبلغ المستحق نقداً عند التوصيل" : "Cash due on delivery"}</span>
                <span className={styles.codSummaryAmount}>
                  {finalOrderPrice} {currency.symbol}
                </span>
              </div>
              <div className={styles.codSummaryRow}>
                <span>{isRtl ? "رقم الهاتف المؤكد" : "Verified mobile"}</span>
                <span>{normalizedDeliveryMobile}</span>
              </div>
              {formattedDeliveryAddress && (
                <p className={styles.codSummaryAddress}>{formattedDeliveryAddress}</p>
              )}
            </div>

            <div className={styles.codWarningBox}>
              {isRtl
                ? "يتم تجهيز طلبات الدفع عند الاستلام فوراً ولا يمكن إلغاؤها إلكترونياً بعد تأكيد الطلب."
                : "Cash on delivery orders are processed immediately and cannot be cancelled online once placed."}
            </div>

            {/* 8-Second Auto-Approve Animated Confirm Button */}
            <button
              type="button"
              className={styles.codAutoConfirmBtn}
              disabled={isLoading}
              onClick={() => executeStoreOrder()}
            >
              <span
                className={styles.codAutoFillBar}
                style={{ animationDuration: `${COD_AUTO_CONFIRM_SECONDS}s` }}
                aria-hidden="true"
              />
              <span className={styles.codAutoBtnContent}>
                <span className={styles.codAutoBtnLabelGroup}>
                  <span className={styles.codAutoBtnTitle}>
                    {isRtl ? "تأكيد الطلب نقداً" : "Confirm cash order"}
                  </span>
                  <span className={styles.codAutoBtnSub}>
                    {isRtl
                      ? `سيتم التأكيد تلقائياً خلال ${codCountdown} ثوانٍ (اضغط للتأكيد الآن)`
                      : `Auto-confirming in ${codCountdown}s (tap to confirm now)`}
                  </span>
                </span>

                <span className={styles.codCountdownBadge} aria-hidden="true">
                  <svg className={styles.codCountdownSvg} viewBox="0 0 24 24">
                    <circle className={styles.codCountdownTrack} cx="12" cy="12" r="10" />
                    <circle
                      className={styles.codCountdownProgress}
                      cx="12"
                      cy="12"
                      r="10"
                      style={{ animationDuration: `${COD_AUTO_CONFIRM_SECONDS}s` }}
                    />
                  </svg>
                  <span className={styles.codCountdownNum}>{codCountdown}s</span>
                </span>
              </span>
            </button>

            <div className={styles.codSecondaryActions}>
              <button
                type="button"
                className={styles.codSwitchOnlineBtn}
                onClick={() => {
                  setShowCodConfirmModal(false);
                  setSelectedOption("paytabs");
                }}
              >
                {codFeeAmount > 0
                  ? isRtl
                    ? `الدفع بالبطاقة بدلاً من ذلك (وفر ${codFeeAmount} ${currency.symbol})`
                    : `Pay by card instead (save ${codFeeAmount} ${currency.symbol})`
                  : isRtl
                  ? "الدفع بالبطاقة بدلاً من ذلك"
                  : "Pay by card instead"}
              </button>

              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => setShowCodConfirmModal(false)}
              >
                {isRtl ? "إلغاء والعودة" : "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Address Modal */}
      {(isAddingNewAddress || isEditingAddress) && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            setIsAddingNewAddress(false);
            setIsEditingAddress(false);
            setEditingAddressId(null);
            setAddressSaveError(null);
          }}
        >
          <div
            ref={addressModalRef}
            className={styles.modalSheet}
            onKeyDown={handleAddressModalKeyDown}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {isEditingAddress
                  ? isRtl
                    ? "تعديل العنوان"
                    : "Edit address"
                  : isRtl
                  ? "إضافة عنوان"
                  : "Add address"}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label={isRtl ? "إغلاق" : "Close"}
                onClick={() => {
                  setIsAddingNewAddress(false);
                  setIsEditingAddress(false);
                  setEditingAddressId(null);
                  setAddressSaveError(null);
                  setNewAddressForm({ area: "", building: "", emirates: "" });
                }}
              >
                <CloseIcon />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.875rem" }}>
              <div className={styles.fieldGroup}>
                <label htmlFor="modal_new_addr_area" className={styles.fieldLabel}>
                  <span>
                    {isRtl ? "المنطقة" : "Area / Mantaqa"}
                    <span className={styles.requiredStar}>*</span>
                  </span>
                </label>
                <input
                  ref={modalAreaInputRef}
                  id="modal_new_addr_area"
                  type="text"
                  name="area"
                  autoComplete="address-level2"
                  enterKeyHint="next"
                  data-checkout-box="true"
                  maxLength={15}
                  className={styles.inputControl}
                  placeholder={isRtl ? "مردف" : "Mirdif"}
                  value={newAddressForm.area}
                  onChange={handleNewAddressChange}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="modal_new_addr_building" className={styles.fieldLabel}>
                  <span>
                    {isRtl ? "المبنى / الفيلا / الشقة" : "Building / Villa / Apartment"}
                    <span className={styles.requiredStar}>*</span>
                  </span>
                </label>
                <input
                  id="modal_new_addr_building"
                  type="text"
                  name="building"
                  autoComplete="street-address"
                  enterKeyHint="next"
                  data-checkout-box="true"
                  className={styles.inputControl}
                  placeholder={isRtl ? "اسم المبنى ورقم الشقة" : "Building and unit"}
                  value={newAddressForm.building}
                  onChange={handleNewAddressChange}
                />
              </div>

              <div className={styles.fieldGroup}>
                <label htmlFor="modal_new_addr_emirates" className={styles.fieldLabel}>
                  <span>
                    {isRtl ? "الإمارة" : "Emirate"}
                    <span className={styles.requiredStar}>*</span>
                  </span>
                </label>
                <div className={styles.selectWrap}>
                  <select
                    id="modal_new_addr_emirates"
                    name="emirates"
                    autoComplete="address-level1"
                    data-checkout-box="true"
                    className={styles.selectControl}
                    value={newAddressForm.emirates}
                    onChange={handleNewAddressChange}
                  >
                    <option value="">{isRtl ? "اختر الإمارة" : "Select emirate"}</option>
                    {EMIRATES_LIST.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <span className={styles.selectChevron}>
                    <ChevronDownIcon />
                  </span>
                </div>
              </div>

              {addressSaveError && <div className={styles.otpAlertError}>{addressSaveError}</div>}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => {
                  setIsAddingNewAddress(false);
                  setIsEditingAddress(false);
                  setEditingAddressId(null);
                  setAddressSaveError(null);
                  setNewAddressForm({ area: "", building: "", emirates: "" });
                }}
              >
                {isRtl ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                className={styles.modalSaveBtn}
                disabled={addressSaving}
                onClick={saveNewAddress}
              >
                {addressSaving
                  ? isRtl
                    ? "جاري الحفظ..."
                    : "Saving..."
                  : isRtl
                  ? "حفظ"
                  : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Saved Addresses Modal (in-checkout replacement for /account_edit_address) */}
      {showManageAddressesModal && (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            setShowManageAddressesModal(false);
            setManageDeleteTargetId(null);
            setAddressSaveError(null);
          }}
        >
          <div
            className={`${styles.modalSheet} ${styles.modalSheetManage}`}
            role="dialog"
            aria-modal="true"
            dir={isRtl ? "rtl" : "ltr"}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {isRtl ? "إدارة العناوين" : "Manage addresses"}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label={isRtl ? "إغلاق" : "Close"}
                onClick={() => {
                  setShowManageAddressesModal(false);
                  setManageDeleteTargetId(null);
                  setAddressSaveError(null);
                }}
              >
                <CloseIcon />
              </button>
            </div>

            <p className={styles.manageHint}>
              {isRtl
                ? "يمكنك حفظ عنوانين كحد أقصى (المنزل وعنوان آخر) واختيار عنوان التوصيل لطلبك."
                : "You can save up to 2 delivery addresses (Home and Other) and choose where to deliver."}
            </p>

            {addressSaveError && (
              <div className={styles.otpAlertError} style={{ marginBottom: "0.75rem" }}>
                {addressSaveError}
              </div>
            )}

            {savedAddresses.length === 0 ? (
              <div className={styles.manageEmptyBox}>
                <p style={{ margin: 0 }}>
                  {isRtl ? "لا توجد عناوين محفوظة بعد." : "No saved addresses yet."}
                </p>
              </div>
            ) : (
              <div className={styles.manageAddrList}>
                {savedAddresses.map((addr, idx) => {
                  const isSelected = selectedAddressId === addr.id;
                  const isBusy = manageActionLoadingId === addr.id;
                  const isConfirmingDelete = manageDeleteTargetId === addr.id;

                  return (
                    <div
                      key={addr.id}
                      className={`${styles.addressCard} ${
                        isSelected ? styles.addressCardSelected : ""
                      }`}
                      onClick={() => selectSavedAddress(addr)}
                    >
                      <div className={styles.addressCardTop}>
                        <div className={styles.addressCardRadioRow}>
                          <TickIndicator selected={isSelected} />
                          <span className={styles.addressTypeBadge}>
                            {idx === 0
                              ? isRtl
                                ? "المنزل"
                                : "Home"
                              : isRtl
                              ? "آخر"
                              : "Other"}
                          </span>
                          {addr.isDefault && (
                            <span className={styles.primaryTag}>
                              ({isRtl ? "الافتراضي" : "Default"})
                            </span>
                          )}
                        </div>
                      </div>

                      <p className={styles.addressCardName}>
                        {addr.name || "-"}
                        {addr.mobile && (
                          <span className={styles.addressCardMeta}>{addr.mobile}</span>
                        )}
                      </p>
                      <p className={styles.addressCardStreet}>
                        {addr.building || "-"}, {addr.area || "-"}
                        {addr.emirates ? `, ${addr.emirates}` : ""}, UAE
                      </p>

                      {isConfirmingDelete ? (
                        <div
                          className={styles.manageDeleteConfirmRow}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>
                            {isRtl ? "تأكيد حذف هذا العنوان؟" : "Delete this address?"}
                          </span>
                          <div className={styles.manageAddrActions}>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleConfirmDeleteSavedAddress(addr)}
                              className={styles.manageDangerBtn}
                            >
                              {isBusy
                                ? isRtl
                                  ? "جاري الحذف..."
                                  : "Deleting..."
                                : isRtl
                                ? "تأكيد الحذف"
                                : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setManageDeleteTargetId(null)}
                              className={styles.manageGhostBtn}
                            >
                              {isRtl ? "إلغاء" : "Cancel"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={styles.manageAddrActions}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!addr.isDefault && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetDefaultSavedAddress(addr)}
                              className={styles.manageGhostBtn}
                            >
                              {isRtl ? "تعيين كافتراضي" : "Set as default"}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setShowManageAddressesModal(false);
                              setEditingAddressId(addr.id);
                              setIsEditingAddress(true);
                              setIsAddingNewAddress(false);
                              setAddressSaveError(null);
                              setNewAddressForm({
                                area: addr.area || "",
                                building: addr.building || "",
                                emirates: addr.emirates || "",
                              });
                            }}
                            className={styles.manageGhostBtn}
                          >
                            {isRtl ? "تعديل" : "Edit"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setManageDeleteTargetId(addr.id)}
                            className={styles.manageDangerTextBtn}
                          >
                            {isRtl ? "حذف" : "Delete"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className={styles.modalFooter}>
              {savedAddresses.length < 2 && (
                <button
                  type="button"
                  className={styles.modalCancelBtn}
                  onClick={() => {
                    setShowManageAddressesModal(false);
                    setIsAddingNewAddress(true);
                    setIsEditingAddress(false);
                    setEditingAddressId(null);
                    setAddressSaveError(null);
                    setNewAddressForm({ area: "", building: "", emirates: "" });
                  }}
                >
                  {isRtl ? "+ إضافة عنوان" : "+ Add address"}
                </button>
              )}
              <button
                type="button"
                className={styles.modalSaveBtn}
                onClick={() => {
                  setShowManageAddressesModal(false);
                  setManageDeleteTargetId(null);
                }}
              >
                {isRtl ? "تم" : "Done"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Checkout Privacy Policy & Terms Modal */}
      {activePolicyModal && (
        <div
          className={styles.modalBackdrop}
          onClick={() => setActivePolicyModal(null)}
        >
          <div
            className={`${styles.modalSheet} ${styles.modalSheetWide}`}
            role="dialog"
            aria-modal="true"
            dir={isRtl ? "rtl" : "ltr"}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {activePolicyModal === "privacy"
                  ? isRtl
                    ? "سياسة الخصوصية"
                    : "Privacy Policy"
                  : isRtl
                  ? "الشروط والأحكام"
                  : "Terms & Conditions"}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label={isRtl ? "إغلاق" : "Close"}
                onClick={() => setActivePolicyModal(null)}
              >
                <CloseIcon />
              </button>
            </div>

            <div className={styles.policyModalBody}>
              {activePolicyModal === "privacy" ? <Privacy /> : <Terms />}
            </div>

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={() => setActivePolicyModal(null)}
              >
                {isRtl ? "إغلاق" : "Close"}
              </button>
              {activePolicyModal === "terms" && (
                <button
                  type="button"
                  className={styles.modalSaveBtn}
                  onClick={() => {
                    setTermsAccepted(true);
                    if (fieldErrors.terms) {
                      setFieldErrors((prev) => ({ ...prev, terms: undefined }));
                    }
                    setActivePolicyModal(null);
                  }}
                >
                  {isRtl ? "موافقة وإغلاق" : "Accept & Close"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Available Offers Modal */}
      {showCouponModal && isPromoUnlocked && (
        <div className={styles.modalBackdrop} onClick={() => setShowCouponModal(false)}>
          <div
            ref={addressModalRef}
            className={styles.modalSheet}
            onKeyDown={handleAddressModalKeyDown}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                {isRtl ? "العروض المتاحة" : "Available offers"}
              </h3>
              <button
                type="button"
                className={styles.modalCloseBtn}
                aria-label={isRtl ? "إغلاق" : "Close"}
                onClick={() => setShowCouponModal(false)}
              >
                <CloseIcon />
              </button>
            </div>

            {couponLoading ? (
              <div className="coupon-loading">{isRtl ? "جاري التحميل..." : "Loading..."}</div>
            ) : coupons.length === 0 ? (
              <div className="coupon-empty">
                {isRtl ? "لا توجد كوبونات متاحة." : "No coupons available."}
              </div>
            ) : (
              <div className="coupon-body" style={{ padding: 0 }}>
                {coupons.map((c, idx) => {
                  const expired = isExpired(c.end_date);
                  const itemKey = c.id || `coupon-${idx}`;
                  return (
                    <div key={itemKey} className={`coupon-ticket ${expired ? "expired" : ""}`}>
                      <div className="coupon-left">
                        <div className="coupon-title">{c.title || "Offer"}</div>
                        <div className="coupon-desc">
                          {c.description ||
                            (c.coupon_type === "percent"
                              ? `${c.value}% off`
                              : `AED ${c.value} off`)}
                        </div>
                        <div className="coupon-validity" style={{ fontSize: "11px", color: "#888" }}>
                          {expired
                            ? `Expired ${c.end_date?.slice(0, 10)}`
                            : `Valid until ${c.end_date?.slice(0, 10)}`}
                        </div>
                      </div>
                      <div className="coupon-right">
                        <div
                          className={`coupon-code-box ${copiedId === itemKey ? "copied" : ""}`}
                          onClick={() => !expired && handleCopy(c.code, itemKey)}
                        >
                          <span className="coupon-code">{c.code}</span>
                        </div>
                        {!expired ? (
                          <button
                            type="button"
                            className={`apply-btn ${copiedId === itemKey ? "applied" : ""}`}
                            onClick={() => handleSelectCoupon(c.code, itemKey)}
                          >
                            {copiedId === itemKey
                              ? isRtl
                                ? "تم الاختيار"
                                : "Selected"
                              : isRtl
                              ? "استخدام"
                              : "Use code"}
                          </button>
                        ) : (
                          <div className="coupon-expired-badge">Expired</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
