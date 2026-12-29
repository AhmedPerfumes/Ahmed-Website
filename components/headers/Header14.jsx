"use client";
import Link from "next/link";
import CartLength from "./components/CartLength";
import Nav from "./components/Nav";
import { openCart } from "@/utlis/openCart";
import User from "./components/User";
import UserLoggedIn from "./components/UserLoggedIn";
import { currencyOptions, languageOptions2 } from "@/data/footer";

import Image from "next/image";

import { useRef, useState, useEffect, useCallback } from "react";
import { FiLogOut, FiUser, FiShoppingBag } from "react-icons/fi";
import { TbTruckDelivery } from "react-icons/tb";
import { IoLocationOutline } from "react-icons/io5";
import { useMenu } from "../../context/MenuContext";
import { useUser } from "../../context/UserContext";
import { authFetch } from "@/lib/apiClient";
import { useContextElement } from "@/context/Context";
import { useLocale, useTranslations } from "next-intl";
import { useRouter, usePathname } from "../../i18n/routing";
import { renderPrice } from "@/utlis/priceRenderer";
import { useUaeTheme } from "@/utils/uaeTheme";
import { useWinterTheme } from "@/utils/winterTheme";
import { WinterHeaderMountains } from "@/components/new-homepage/WinterDecor";
import Skeleton from "@mui/material/Skeleton";
import "./Header14.css";

const UaeFlagMiniIcon = () => (
    <svg
        className="uae-mini-flag flex-shrink-0"
        width="22"
        height="15"
        viewBox="0 0 24 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
    >
        <rect width="24" height="16" rx="1.5" fill="#FFFFFF" />
        <rect x="6" y="0" width="18" height="5.33" fill="#00732F" />
        <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
        <rect x="6" y="10.67" width="18" height="5.33" fill="#111111" />
        <rect x="0" y="0" width="6.5" height="16" fill="#CE1126" />
        <rect
            x="0.25"
            y="0.25"
            width="23.5"
            height="15.5"
            rx="1.25"
            stroke="rgba(0,0,0,0.08)"
            strokeWidth="0.5"
        />
    </svg>
);

const HeaderSkeleton = () => {
    const t = useTranslations();
    const locale = useLocale();
    const isUaeTheme = useUaeTheme();
    const isWinterTheme = useWinterTheme();

    const handleLangChange = (e) => {
        const newLocale = e.target.value;
        if (!newLocale) return;
        const currentPath = window.location.pathname;
        const currentSearch = window.location.search || "";
        const currentHash = window.location.hash || "";

        const match = currentPath.match(/^\/(en|ar)(\/.*)?$/);
        let newPath;
        if (match) {
            newPath = `/${newLocale}${match[2] || ""}`;
        } else {
            const cleanPath = currentPath === "/" ? "" : currentPath;
            newPath = `/${newLocale}${cleanPath}`;
        }
        window.location.href = `${newPath}${currentSearch}${currentHash}`;
    };
    return (
        <div className={`header${isUaeTheme ? " header--uae-theme" : isWinterTheme ? " header--winter-theme" : ""}`}>
            <div className={isUaeTheme ? "uae-header-canvas" : isWinterTheme ? "winter-header-canvas" : undefined}>
                {isUaeTheme && (
                    <img
                        src="/assets/images/header/uae-header-flag.png"
                        alt=""
                        aria-hidden="true"
                        className="uae-header-flag-bg"
                    />
                )}
                {/* Top Bar Skeleton */}
                {isUaeTheme ? (
                    <div className="uae-top-bar">
                        <div className="container-fluid px-4 px-xl-5 h-100 d-flex align-items-center gap-3">
                            <div className="d-flex align-items-center flex-shrink-0">
                                <UaeFlagMiniIcon />
                            </div>
                            <div className="uae-marquee-container d-flex align-items-center">
                                <Skeleton
                                    variant="text"
                                    width={320}
                                    height={18}
                                    sx={{ bgcolor: "rgba(166, 123, 48, 0.15)" }}
                                />
                            </div>
                        </div>
                    </div>
                ) : isWinterTheme ? (
                    <div className="winter-top-bar">
                        <div className="container h-100 d-flex align-items-center justify-content-center">
                            <Skeleton
                                variant="text"
                                width={300}
                                height={20}
                                sx={{ bgcolor: "rgba(158, 200, 237, 0.22)" }}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="bg-black header-marquee-bar">
                        <div className="container h-100 d-flex align-items-center justify-content-center">
                            <Skeleton
                                variant="text"
                                width={300}
                                height={20}
                                sx={{ bgcolor: "rgba(255,255,255,0.2)" }}
                            />
                        </div>
                    </div>
                )}

                {/* Middle Bar Skeleton */}
                <div className="header-middle border-bottom">
                    {isUaeTheme && (
                        <img
                            src="/assets/images/header/uae-header-skyline-desktop.png"
                            alt=""
                            aria-hidden="true"
                            className="uae-header-skyline-bg"
                        />
                    )}
                    {!isUaeTheme && isWinterTheme && (
                        <WinterHeaderMountains />
                    )}
                    <div className={isUaeTheme ? "container-fluid d-flex align-items-center px-4 px-xl-5 py-2 position-relative uae-middle-inner" : isWinterTheme ? "container-fluid d-flex align-items-center px-4 px-xl-5 py-2 position-relative winter-middle-inner" : "container-fluid d-flex align-items-center px-5 py-2"}>
                        {/* Left: Currency/Language */}
                        <div className="flex-1 d-flex gap-3 align-items-center">
                            <select className="form-select form-select-sm bg-transparent border-0" name="store-currency" onChange={(e) => window.open(e.target.value, "_blank")}>
                                {currencyOptions.map((option, index) => (
                                    <option key={index} value={option.link} >
                                        {t(option.text)}
                                    </option>
                                )
                                )}
                            </select>
                            {isUaeTheme && <span className="uae-select-divider" aria-hidden="true" />}
                            <select className="form-select form-select-sm bg-transparent border-0" name="store-language" value={locale} onChange={handleLangChange} style={{ cursor: "pointer", outline: "none", }} >
                                {languageOptions2.map((option, index) => (
                                    <option key={index} value={option.value} >
                                        {option.text}
                                    </option>
                                )
                                )}
                            </select>
                        </div>

                        {/* Center: Logo */}
                        <div className="logo">
                            <Link href="/">
                                <Image
                                    loading="eager"
                                    src="/assets/images/logo/Desktop.svg"
                                    width={isUaeTheme ? 108 : 100}
                                    height={isUaeTheme ? 108 : 100}
                                    alt="Ahmed Al Maghribi"
                                />
                            </Link>
                        </div>

                        {/* Right: Search & Tools */}
                        <div className="header-tools d-flex align-items-center flex-1 justify-content-end gap-3">
                            <Skeleton variant="rounded" width={215} height={35} sx={{ bgcolor: "rgba(0,0,0,0.05)" }} className="d-none d-lg-block" />
                            <Skeleton variant="circular" width={22} height={22} sx={{ bgcolor: "rgba(0,0,0,0.05)" }} />
                            <Skeleton variant="circular" width={22} height={22} sx={{ bgcolor: "rgba(0,0,0,0.05)" }} />
                            <Skeleton variant="circular" width={22} height={22} sx={{ bgcolor: "rgba(0,0,0,0.05)" }} />
                            <Skeleton variant="circular" width={22} height={22} sx={{ bgcolor: "rgba(0,0,0,0.05)" }} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Bar Skeleton */}
            <div className={`header-bottom border-top d-none d-lg-block${isUaeTheme ? " header-bottom--uae-theme" : isWinterTheme ? " header-bottom--winter-theme" : ""}`}>
                <div className="container d-flex justify-content-center py-2" style={{ gap: isUaeTheme ? "4rem" : "5.5rem" }}>
                    {[...Array(8)].map((_, i) => (
                        <Skeleton
                            key={i}
                            variant="text"
                            width={70}
                            height={30}
                            sx={{ bgcolor: "rgba(0,0,0,0.05)" }}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default function Header14() {
    const locale = useLocale();
    const t = useTranslations();
    const isUaeTheme = useUaeTheme();
    const isWinterTheme = useWinterTheme();
    const pathname = usePathname();
    const { isLoggedIn, logout, couponCount } = useUser();
    const { addProductToCart, isAddedToCartProducts, cartProducts = [] } = useContextElement();

    const [scrollState, setScrollState] = useState("visible");
    const [isScrolled, setIsScrolled] = useState(false);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [isHeaderOpen, setIsHeaderOpen] = useState(false);
    const [searchKeyWord, setSearchKeyWord] = useState("");
    const [searchSuggestions, setSearchSuggestions] = useState([]);
    const [isSearching, setIsSearching] = useState(false);
    const [addedId, setAddedId] = useState(null);

    const containerRef = useRef(null);
    const inputRef = useRef(null);
    const lastScrollY = useRef(0);

    const items = [
        {
            href: "/account_dashboard",
            label: locale === "ar" ? "ملفي الشخصي" : "My Profile",
        },
        {
            href: "/account_orders",
            label: locale === "ar" ? "مشترياتي" : "My Purchases",
        },
        {
            href: "/account_edit_address",
            label: locale === "ar" ? "العناوين" : "Addresses",
        },
        {
            href: "/account_reviews",
            label: locale === "ar" ? "تقييماتي" : "My Reviews",
        },
        {
            href: "/account_coupons",
            label: locale === "ar" ? "كوبوناتي" : "My Coupons",
        },
        // {
        //     href: "/account_loyalty",
        //     label: locale === "ar" ? "نقاط الولاء" : "Loyalty Points",
        // },
        {
            href: "/account_devices",
            label: locale === "ar" ? "الأجهزة النشطة" : "Active Devices",
        },
    ];

    const isActive = (href) => pathname === href || pathname.startsWith(href);

    useEffect(() => {
        const fetchSuggestions = async () => {
            if (searchKeyWord.trim().length < 2) {
                setSearchSuggestions([]);
                return;
            }

            setIsSearching(true);
            try {
                // Your new Laravel GET endpoint (auth-aware for customer Testing Gate)
                const response = await authFetch(
                    `api/search-suggestions?keyword=${encodeURIComponent(searchKeyWord)}`,
                    { cache: "no-store" }
                );
                const result = await response.json();
                if (result.success) {
                    setSearchSuggestions(result.data);
                }
            } catch (err) {
                // console.error("Search suggestion error:", err);
            } finally {
                setIsSearching(false);
            }
        };

        const timeoutId = setTimeout(fetchSuggestions, 300); // 300ms Debounce
        return () => clearTimeout(timeoutId);
    }, [searchKeyWord]);

    // --- Scroll header hide/show ---
    useEffect(() => {
        let hideThreshold = 150;
        let lastShowY = 0;

        const handleScroll = () => {
            const currentScrollY = window.scrollY;

            // Track if we've scrolled past the full header
            setIsScrolled(currentScrollY > 100);

            if (currentScrollY <= 50) {
                setScrollState("visible");
                lastShowY = currentScrollY;
            } else if (currentScrollY > lastScrollY.current) {
                if (currentScrollY - lastShowY > hideThreshold)
                    setScrollState("hidden");
            } else if (currentScrollY < lastScrollY.current) {
                setScrollState("visible");
                lastShowY = currentScrollY;
            }

            lastScrollY.current = currentScrollY;
        };

        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    // --- Search popup ---
    useEffect(() => {
        document.body.style.overflow = isPopupOpen ? "hidden" : "auto";
    }, [isPopupOpen]);

    useEffect(() => {
        const handleEsc = (e) => {
            if (e.key === "Escape") setIsPopupOpen(false);
        };
        window.addEventListener("keydown", handleEsc);
        return () => window.removeEventListener("keydown", handleEsc);
    }, []);

    useEffect(() => {
        if (isPopupOpen && inputRef.current) inputRef.current.focus();
    }, [isPopupOpen]);

    // --- Search handler ---
    const handleChange = (e) => setSearchKeyWord(e.target.value);
    const onSearch = (event) => {
        event.preventDefault();
        const cleanedKeyword = removeSpecialCharactersAndAmp(searchKeyWord)
            .split(" ")
            .join("-");
        window.location.href = `/${locale}/shop?q=${cleanedKeyword}`;
    };
    function removeSpecialCharactersAndAmp(str) {
        let cleanedStr = str.replace(/&amp;/g, "");
        cleanedStr = cleanedStr.replace(/[^\w\s-]/g, "");
        return cleanedStr.replace(/\s+/g, " ").trim();
    }

    const isProductInCart = useCallback(
        (productId) => {
            if (!productId) return false;
            if (typeof isAddedToCartProducts === "function" && isAddedToCartProducts(productId)) {
                return true;
            }
            return (cartProducts || []).some(
                (p) => String(p.product_id) === String(productId) && !p.is_gift
            );
        },
        [isAddedToCartProducts, cartProducts]
    );

    const handleAddToCart = (product) => {
        const prodId = product?.product_id || product?.id;
        if (!product || product.in_stock === false || isProductInCart(prodId)) return;
        const cartItem = {
            ...product,
            id: prodId,
            product_id: prodId,
            product_name: product.product_name || product.name,
            name: product.name || product.product_name,
            price: product.price,
            sale_price: product.sale_price || null,
            image: product.image || (Array.isArray(product.images) ? product.images[0] : (product.product_image || "")),
            images: Array.isArray(product.images) ? JSON.stringify(product.images) : (product.images || "[]"),
            quantity: 1,
            category_name: product.category_name || "",
            subcategory: product.subcategory || (product.subcategory_name ? { subcategory_name: product.subcategory_name } : null),
            subcategory_name: product.subcategory_name || product.subcategory?.subcategory_name || "",
        };
        addProductToCart(cartItem);
        // openCart();
        setAddedId(prodId);
    };

    // --- Logout ---
    const handleLogout = async (e) => {
        if (e) e.preventDefault();
        await logout();
        router.replace(`/login_register`);
    };


    // --- Language change ---
    const handleLangChange = (e) => {
        const newLocale = e.target.value;
        if (!newLocale) return;
        const currentPath = window.location.pathname;
        const currentSearch = window.location.search || "";
        const currentHash = window.location.hash || "";

        const match = currentPath.match(/^\/(en|ar)(\/.*)?$/);
        let newPath;
        if (match) {
            newPath = `/${newLocale}${match[2] || ""}`;
        } else {
            const cleanPath = currentPath === "/" ? "" : currentPath;
            newPath = `/${newLocale}${cleanPath}`;
        }
        window.location.href = `${newPath}${currentSearch}${currentHash}`;
    };

    // --- Menu context ---
    const {
        categoriesSubCategories,
        topHeader,
        countries,
        isLoading: isMenuLoading,
        error,
        currency,
    } = useMenu();

    const activeCountryOptions = (countries && countries.length > 0)
        ? countries.map(c => ({ text: c.name, link: c.link || "#" }))
        : currencyOptions;

    if (isMenuLoading) return <HeaderSkeleton />;
    if (error) return <div>{error}</div>;



    return (
        <>
            {/* <HeaderSkeleton /> */}
            <header
                id="header"
                className={`header${isUaeTheme ? " header--uae-theme" : isWinterTheme ? " header--winter-theme" : ""}`}
            >
                <div className={isUaeTheme ? "uae-header-canvas" : isWinterTheme ? "winter-header-canvas" : undefined}>
                    {isUaeTheme && (
                        <img
                            src="/assets/images/header/uae-header-flag.png"
                            alt=""
                            aria-hidden="true"
                            className="uae-header-flag-bg"
                        />
                    )}

                    {/* Top Bar: Dynamic marquee styled in UAE ivory-gold design when active, else default black marquee */}
                    {isUaeTheme ? (
                        <div className="uae-top-bar" style={{ overflow: "hidden" }}>
                            <div className="container-fluid px-4 px-xl-5 h-100 d-flex align-items-center gap-3">
                                <div className="uae-top-bar__flag-badge d-flex align-items-center flex-shrink-0">
                                    <UaeFlagMiniIcon />
                                </div>
                                <div
                                    className="uae-marquee-container d-flex align-items-center"
                                    dir="ltr"
                                >
                                    <div
                                        className="marquee-track uae-marquee-track"
                                        style={{
                                            animation:
                                                locale === "ar"
                                                    ? "marquee-rtl 90s linear infinite"
                                                    : "marquee-ltr 90s linear infinite",
                                            height: "100%",
                                        }}
                                    >
                                        {[...Array(20)].map((_, idx) =>
                                            topHeader.map((elm, i) => (
                                                <span
                                                    key={`${idx}-${i}`}
                                                    className="d-flex align-items-center"
                                                >
                                                    <Link
                                                        href={`/${locale}/${elm.color}`}
                                                        className="text-decoration-none mx-4 uae-marquee-link"
                                                        style={{ whiteSpace: "nowrap" }}
                                                    >
                                                        {t(
                                                            elm.title
                                                                .split(" ")
                                                                .slice(0, 13)
                                                                .join(" ")
                                                        )}
                                                    </Link>
                                                    <span className="uae-top-bar__sep" aria-hidden="true">
                                                        |
                                                    </span>
                                                </span>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : isWinterTheme ? (
                        <div
                            className="winter-top-bar"
                            style={{ overflow: "hidden" }}
                        >
                            <div
                                className="winter-marquee-container d-flex align-items-center"
                                dir="ltr"
                            >
                                <div
                                    className="marquee-track"
                                    style={{
                                        animation:
                                            locale === "ar"
                                                ? "marquee-rtl 90s linear infinite"
                                                : "marquee-ltr 90s linear infinite",
                                        height: "100%",
                                    }}
                                >
                                    {[...Array(20)].map((_, idx) =>
                                        topHeader.map((elm, i) => (
                                            <span
                                                key={`${idx}-${i}`}
                                                className="d-flex align-items-center"
                                            >
                                                <Link
                                                    href={`/${locale}/${elm.color}`}
                                                    className="text-decoration-none mx-5 winter-marquee-link"
                                                    style={{
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {t(
                                                        elm.title
                                                            .split(" ")
                                                            .slice(0, 13)
                                                            .join(" ")
                                                    )}
                                                </Link>
                                                <span className="winter-top-bar__sep" aria-hidden="true">
                                                    ❄
                                                </span>
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div
                            className="bg-black header-marquee-bar"
                            style={{ overflow: "hidden" }}
                        >
                            {/* Marquee Container - Overflow Hidden */}
                            <div
                                className="marquee-container d-flex align-items-center"
                                dir="ltr"
                            >
                                <div
                                    className="marquee-track"
                                    style={{
                                        animation:
                                            locale === "ar"
                                                ? "marquee-rtl 90s linear infinite"
                                                : "marquee-ltr 90s linear infinite",
                                        height: "100%",
                                    }}
                                >
                                    {[...Array(20)].map((_, idx) =>
                                        topHeader.map((elm, i) => (
                                            <span
                                                key={`${idx}-${i}`}
                                                className="d-flex align-items-center"
                                            >
                                                <Link
                                                    href={`/${locale}/${elm.color}`}
                                                    className="text-white text-decoration-none text-uppercase fw-bold mx-5 marquee-link"
                                                    style={{
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    {t(
                                                        elm.title
                                                            .split(" ")
                                                            .slice(0, 13)
                                                            .join(" ")
                                                    )}
                                                </Link>
                                                <span className="text-white opacity-50">
                                                    -
                                                </span>
                                            </span>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                {/* Search Popup */}
                <div
                    ref={containerRef}
                    className={`search-popup-wrapper hover-container ${isPopupOpen ? "js-content_visible" : "js-content_hidden"
                        }`}
                >
                    <div className="search-popup js-hidden-content">
                        <button
                            type="button"
                            className="btn-close search-popup__close"
                            aria-label="Close"
                            onClick={() => setIsPopupOpen(false)}
                        >
                            ✕
                        </button>
                        <form
                            onSubmit={onSearch}
                            className="search-field container"
                        >
                            <p className="text-uppercase text-secondary fw-medium mb-4">
                                {t("title")}
                            </p>
                            <div className="position-relative">
                                <input
                                    ref={inputRef}
                                    className="search-field__input search-popup__input w-100 fw-medium"
                                    type="text"
                                    name="search-keyword"
                                    placeholder={t("Search Products")}
                                    value={searchKeyWord}
                                    onChange={handleChange}
                                    style={{
                                        paddingLeft:
                                            locale === "ar" ? "3rem" : "1rem",
                                        paddingRight:
                                            locale === "ar" ? "1rem" : "3rem",
                                        textAlign:
                                            locale === "ar" ? "right" : "left",
                                    }}
                                />
                                <button
                                    className="btn-icon search-popup__submit"
                                    type="submit"
                                    style={{
                                        right: locale === "ar" ? "auto" : "0",
                                        left: locale === "ar" ? "0" : "auto",
                                        position: "absolute",
                                        top: "0",
                                        height: "100%",
                                    }}
                                >
                                    <svg
                                        className="d-block"
                                        width="20"
                                        height="20"
                                        viewBox="0 0 20 20"
                                        fill="none"
                                    >
                                        <use href="#icon_search" />
                                    </svg>
                                </button>
                                <button
                                    className="btn-icon btn-close-lg search-popup__reset"
                                    type="reset"
                                ></button>
                            </div>
                            <div className="search-popup__results">
                                {/* Show Loading State */}
                                {isSearching && (
                                    <div className="p-4 text-center">
                                        <div
                                            className="spinner-border spinner-border-sm text-dark me-2"
                                            role="status"
                                        ></div>
                                        <span className="fs-14">
                                            {t("Searching...")}
                                        </span>
                                    </div>
                                )}

                                {/* Show Results */}
                                {!isSearching &&
                                    searchSuggestions.length > 0 && (
                                        <div className="search-suggestion">
                                            <h6 className="search-suggestion-title">
                                                {t("Product Results")}
                                            </h6>
                                            <ul className="list-unstyled mb-0">
                                                {searchSuggestions.map(
                                                    (item, index) => {
                                                        const prodId = item.product_id || item.id;
                                                        const isInCart = isProductInCart(prodId);
                                                        const isAdded = isInCart || addedId === prodId;
                                                        const isOutOfStock = item.in_stock === false;
                                                        return (
                                                            <li
                                                                key={prodId || index}
                                                                className="suggestion-item d-flex align-items-center justify-content-between gap-3"
                                                            >
                                                                <Link
                                                                    href={`/${locale}${item.url_path}`}
                                                                    className="d-flex align-items-center gap-3 text-decoration-none flex-grow-1 min-w-0"
                                                                    onClick={() =>
                                                                        setIsPopupOpen(
                                                                            false
                                                                        )
                                                                    }
                                                                >
                                                                    <img
                                                                        src={`${process.env.NEXT_PUBLIC_API_URL}storage/${item.image}`}
                                                                        alt={
                                                                            item.name
                                                                        }
                                                                        className="suggestion-image flex-shrink-0"
                                                                        onError={(
                                                                            e
                                                                        ) => {
                                                                            e.target.src =
                                                                                "/assets/images/placeholder.png";
                                                                        }}
                                                                    />
                                                                    <div className="flex-grow-1 min-w-0">
                                                                        <span className="suggestion-name text-truncate">{item.name}</span>
                                                                        <div className="suggestion-price-wrapper">
                                                                            {/* Pass the item (product) and the global currency context */}
                                                                            {renderPrice(item, currency)}
                                                                        </div>
                                                                    </div>
                                                                </Link>

                                                                <button
                                                                    type="button"
                                                                    className={`suggestion-add-cart-btn flex-shrink-0 ${isAdded ? "added" : ""} ${isOutOfStock ? "disabled" : ""}`}
                                                                    disabled={isOutOfStock || isAdded}
                                                                    onClick={(e) => {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();
                                                                        handleAddToCart(item);
                                                                    }}
                                                                    title={
                                                                        isOutOfStock
                                                                            ? t("Out Of Stock")
                                                                            : isAdded
                                                                                ? (locale === "ar" ? "تمت الإضافة" : "Added")
                                                                                : (item?.collection_name?.trim()?.toLowerCase() === "pre book" || item?.collection_name?.trim()?.toLowerCase() === "pre-book")
                                                                                    ? (t.has("Pre Book") ? t("Pre Book") : "Pre Book")
                                                                                    : t("Add To Cart")
                                                                    }
                                                                >
                                                                    {isAdded ? (
                                                                        <>
                                                                            <svg
                                                                                width="14"
                                                                                height="14"
                                                                                viewBox="0 0 24 24"
                                                                                fill="none"
                                                                                stroke="currentColor"
                                                                                strokeWidth="2.5"
                                                                            >
                                                                                <polyline points="20 6 9 17 4 12"></polyline>
                                                                            </svg>
                                                                            <span>{locale === "ar" ? "تمت الإضافة" : "Added"}</span>
                                                                        </>
                                                                    ) : isOutOfStock ? (
                                                                        <span>{t("Out Of Stock")}</span>
                                                                    ) : (
                                                                        <>
                                                                            <svg
                                                                                width="14"
                                                                                height="14"
                                                                                viewBox="0 0 24 24"
                                                                                fill="none"
                                                                                stroke="currentColor"
                                                                                strokeWidth="2"
                                                                                strokeLinecap="round"
                                                                                strokeLinejoin="round"
                                                                            >
                                                                                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
                                                                                <line x1="3" y1="6" x2="21" y2="6"></line>
                                                                                <path d="M16 10a4 4 0 0 1-8 0"></path>
                                                                            </svg>
                                                                            <span>
                                                                                {(item?.collection_name?.trim()?.toLowerCase() === "pre book" || item?.collection_name?.trim()?.toLowerCase() === "pre-book")
                                                                                    ? (t.has("Pre Book") ? t("Pre Book") : "Pre Book")
                                                                                    : t("Add To Cart")}
                                                                            </span>
                                                                        </>
                                                                    )}
                                                                </button>
                                                            </li>
                                                        );
                                                    }
                                                )}
                                            </ul>
                                            <div className="search-results__footer">
                                                <Link
                                                    href={`/${locale}/shop?q=${searchKeyWord}`}
                                                    className="view-all-btn"
                                                    onClick={() => setIsPopupOpen(false)}
                                                >
                                                    {t("View All Results")} ({searchSuggestions.length}+)
                                                </Link>
                                            </div>
                                        </div>
                                    )}

                                {/* Show No Results Found */}
                                {!isSearching &&
                                    searchKeyWord.length > 2 &&
                                    searchSuggestions.length === 0 && (
                                        <div className="p-4 text-center text-muted fs-14">
                                            {t("No products found for")} "
                                            {searchKeyWord}"
                                        </div>
                                    )}

                                {/* Default Quicklinks (only show when input is empty) */}
                                {searchKeyWord.length === 0 && (
                                    <div className="p-4">
                                        <h6 className="sub-menu__title fs-base">
                                            {t("Quicklinks")}
                                        </h6>
                                        <ul className="sub-menu__list list-unstyled">
                                            <li className="sub-menu__item">
                                                <Link
                                                    href={`/${locale}/shop/perfumes/oriental-fragrance/zumar`}
                                                    className="menu-link menu-link_us-s"
                                                >
                                                    {t("Zumar")}
                                                </Link>
                                            </li>
                                            <li className="sub-menu__item">
                                                <Link
                                                    href={`/${locale}/shop/perfumes/oriental-fragrance/marj`}
                                                    className="menu-link menu-link_us-s"
                                                >
                                                    {t("Marj")}
                                                </Link>
                                            </li>
                                            <li className="sub-menu__item">
                                                <Link
                                                    href={`/${locale}/shop/perfumes/occidental-fragrance/oud-roses`}
                                                    className="menu-link menu-link_us-s"
                                                >
                                                    {t("Oud & Roses")}
                                                </Link>
                                            </li>
                                            <li className="sub-menu__item">
                                                <Link
                                                    href={`/${locale}/shop/perfumes/oriental-fragrance/bin-shaikh`}
                                                    className="menu-link menu-link_us-s"
                                                >
                                                    {t("Bin Shaikh")}
                                                </Link>
                                            </li>
                                        </ul>
                                    </div>
                                )}
                            </div>
                        </form>
                    </div>
                </div>

                {/* Header middle */}
                <div className="header-desk_type_8">
                    <div className="header-middle">
                        {isUaeTheme && (
                            <img
                                src="/assets/images/header/uae-header-skyline-desktop.png"
                                alt=""
                                aria-hidden="true"
                                className="uae-header-skyline-bg"
                            />
                        )}
                        {!isUaeTheme && isWinterTheme && (
                            <WinterHeaderMountains />
                        )}
                        <div className={isUaeTheme ? "container-fluid d-flex align-items-center px-4 px-xl-5 position-relative uae-middle-inner" : isWinterTheme ? "container-fluid d-flex align-items-center px-4 px-xl-5 position-relative winter-middle-inner" : "container-fluid d-flex align-items-center px-5"}>
                            <div className="flex-1 d-flex align-items-center gap-3">
                                <div className="heeader-top__right flex-1 d-flex gap-1 align-items-center">
                                    <select
                                        className="form-select form-select-sm bg-transparent border-0"
                                        name="store-currency"
                                        onChange={(e) =>
                                            window.open(
                                                e.target.value,
                                                "_blank"
                                            )
                                        }
                                    >
                                        {activeCountryOptions.map(
                                            (option, index) => (
                                                <option
                                                    key={index}
                                                    value={option.link}
                                                >
                                                    {t(option.text)}
                                                </option>
                                            )
                                        )}
                                    </select>
                                    {isUaeTheme && (
                                        <span className="uae-select-divider" aria-hidden="true" />
                                    )}
                                    {!isUaeTheme && isWinterTheme && (
                                        <span className="winter-select-divider" aria-hidden="true" />
                                    )}
                                    <select
                                        className="form-select form-select-sm bg-transparent border-0"
                                        name="store-language"
                                        value={locale}
                                        onChange={handleLangChange}
                                        style={{
                                            cursor: "pointer",
                                            outline: "none",
                                        }}
                                    >
                                        {languageOptions2.map(
                                            (option, index) => (
                                                <option
                                                    key={index}
                                                    value={option.value}
                                                >
                                                    {option.text}
                                                </option>
                                            )
                                        )}
                                    </select>
                                </div>
                            </div>

                            <div className="logo">
                                <Link href="/">
                                    <Image
                                        loading="eager"
                                        priority
                                        src="/assets/images/logo/Desktop.svg"
                                        width={isUaeTheme ? 112 : 100}
                                        height={isUaeTheme ? 112 : 100}
                                        alt="Ahmed Al Maghribi"
                                    />
                                </Link>
                            </div>

                            <div className="header-tools d-flex align-items-center flex-1 justify-content-end me-2">
                                <div className="d-none d-lg-flex search-minimal me-2 me-xl-3">
                                    <form
                                        onSubmit={onSearch}
                                        className="position-relative"
                                    >
                                        <input
                                            type="text"
                                            name="search-keyword"
                                            placeholder={t("SEARCH")}
                                            value={searchKeyWord}
                                            onChange={handleChange}
                                            onClick={() => setIsPopupOpen(true)}
                                            className="form-control pe-5"
                                        />
                                        <span className="search-icon">
                                            <svg
                                                width="18"
                                                height="18"
                                                viewBox="0 0 24 24"
                                                aria-hidden="true"
                                            >
                                                <circle
                                                    cx="11"
                                                    cy="11"
                                                    r="6.5"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    strokeWidth="1.5"
                                                />
                                                <line
                                                    x1="16"
                                                    y1="16"
                                                    x2="21"
                                                    y2="21"
                                                    stroke="currentColor"
                                                    strokeWidth="1.5"
                                                    strokeLinecap="round"
                                                />
                                            </svg>
                                        </span>
                                    </form>
                                </div>

                                {/* Account */}
                                <div className="header-tools__item hover-account position-relative">
                                    {!isLoggedIn ? (
                                        <Link
                                            href="/login_register"
                                            className="account-icon-link d-flex align-items-center justify-content-center"
                                            aria-label="Account"
                                        >
                                            <FiUser size={19} strokeWidth={1.5} />
                                        </Link>
                                    ) : (
                                        <Link
                                            href="/account_dashboard"
                                            className="account-icon-link d-flex align-items-center justify-content-center"
                                            aria-haspopup="true"
                                            aria-label="Account Dashboard"
                                        >
                                            <FiUser size={19} strokeWidth={1.5} />
                                        </Link>
                                    )}
                                    <div
                                        className="account-hover-menu"
                                        role="menu"
                                        style={{
                                            left:
                                                locale === "ar" ? "0" : "auto",
                                            right:
                                                locale === "ar" ? "auto" : "0",
                                            minWidth: "200px",
                                        }}
                                    >
                                        {isLoggedIn ? (
                                            <>
                                                <div className="menu-title text-uppercase fw-medium text-start px-3 py-2 border-bottom">
                                                    {locale === "ar"
                                                        ? "إدارة الحساب"
                                                        : "Manage Account"}
                                                </div>
                                                <ul className="list-unstyled mb-0 text-start">
                                                    {items.map((it) => (
                                                        <li
                                                            key={it.href}
                                                            className={
                                                                isActive(
                                                                    it.href
                                                                )
                                                                    ? "active"
                                                                    : ""
                                                            }
                                                        >
                                                            <Link
                                                                href={it.href}
                                                                className="d-flex align-items-center justify-content-between px-3 py-2"
                                                            >
                                                                <span>
                                                                    {it.label}
                                                                </span>
                                                                {it.label
                                                                    .toLowerCase()
                                                                    .includes(
                                                                        "coupon"
                                                                    ) &&
                                                                    couponCount >
                                                                    0 && (
                                                                        <span
                                                                            className="badge rounded-pill bg-danger ms-2"
                                                                            style={{
                                                                                fontSize:
                                                                                    "0.75rem",
                                                                                minWidth:
                                                                                    "1.5rem",
                                                                                textAlign:
                                                                                    "center",
                                                                                marginRight:
                                                                                    locale ===
                                                                                        "ar"
                                                                                        ? "0.5rem"
                                                                                        : "0",
                                                                                marginLeft:
                                                                                    locale ===
                                                                                        "ar"
                                                                                        ? "0"
                                                                                        : "0.5rem",
                                                                            }}
                                                                        >
                                                                            {
                                                                                couponCount
                                                                            }
                                                                        </span>
                                                                    )}
                                                            </Link>
                                                        </li>
                                                    ))}
                                                    <li
                                                        className="divider border-top"
                                                        aria-hidden="true"
                                                    />
                                                    <li className="logout">
                                                        <a
                                                            href="#"
                                                            onClick={
                                                                handleLogout
                                                            }
                                                            className="text-danger fw-medium"
                                                        >
                                                            {" "}
                                                            {locale === "ar"
                                                                ? "تسجيل خروج"
                                                                : "Logout"}{" "}
                                                        </a>
                                                    </li>
                                                </ul>
                                            </>
                                        ) : (
                                            <ul className="list-unstyled mb-0 text-start">
                                                <li>
                                                    <Link href="/login_register">
                                                        {locale === "ar"
                                                            ? "تسجيل الدخول / التسجيل"
                                                            : "Login / Register"}
                                                    </Link>
                                                </li>
                                            </ul>
                                        )}
                                    </div>
                                </div>

                                <Link
                                    className="header-tools__item"
                                    href={`/${locale}/order-tracking`}
                                    title={t("Track Order") || "Track Order"}
                                    aria-label="Track Order"
                                >
                                    <TbTruckDelivery size={20} strokeWidth={1.5} />
                                </Link>
                                <Link
                                    className="header-tools__item"
                                    href={`/${locale}/store-locator`}
                                    title={t("Store Locator") || "Store Locator"}
                                    aria-label="Store Locator"
                                >
                                    <IoLocationOutline size={19} />
                                </Link>
                                <a
                                    onClick={() => openCart()}
                                    className="header-tools__item header-tools__cart js-open-aside"
                                    aria-label="Cart"
                                >
                                    <FiShoppingBag size={19} strokeWidth={1.5} />
                                    <span className="cart-amount d-block position-absolute js-cart-items-count">
                                        <CartLength />
                                    </span>
                                </a>
                            </div>
                        </div>
                    </div>

                </div>
                </div>
            </header>

            {/* Bottom navigation is natively sticky exactly where it usually rests. */}
            <div className={`header-bottom-wrapper d-none d-lg-block ${isScrolled ? 'is-stuck' : ''}${isUaeTheme ? ' header-bottom-wrapper--uae-theme' : isWinterTheme ? ' header-bottom-wrapper--winter-theme' : ''}`}>
                <div className="header-bottom">
                    <div className="container">
                        <div className="sticky-logo align-items-center">
                            <Link href="/">
                                <Image
                                    src="/assets/images/logo/Desktop.svg"
                                    width={45}
                                    height={45}
                                    alt="Ahmed Al Maghribi"
                                    style={{ objectFit: 'contain' }}
                                />
                            </Link>
                        </div>

                        <nav className="navigation d-flex align-items-center justify-content-center py-2 w-100">
                            <ul className="navigation__list list-unstyled d-flex my-1">
                                <Nav
                                    categoriesSubCategories={categoriesSubCategories}
                                />
                            </ul>
                        </nav>

                        <div className="sticky-actions d-flex align-items-center gap-3">
                            <Link href={`/${locale}/order-tracking`} className="header-tools__item d-none d-md-flex align-items-center justify-content-center" title={t("Track Order") || "Track Order"} aria-label="Track Order">
                                <TbTruckDelivery size={20} strokeWidth={1.5} />
                            </Link>
                            <a
                                onClick={() => openCart()}
                                className="header-tools__item header-tools__cart js-open-aside position-relative d-flex align-items-center justify-content-center"
                                style={{ cursor: 'pointer' }}
                                aria-label="Cart"
                            >
                                <FiShoppingBag size={19} strokeWidth={1.5} />
                                <span className="cart-amount d-block position-absolute js-cart-items-count" style={{ top: '-6px', right: '-8px' }}>
                                    <CartLength />
                                </span>
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
