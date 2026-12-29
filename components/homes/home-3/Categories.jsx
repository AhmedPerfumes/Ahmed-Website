"use client";
import { categories2 } from "@/data/categories";
import { Autoplay, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

export default function Categories({ params, subCategories }) {
    const locale = useLocale();
    const pathname = usePathname();
    const categoryName = pathname.split("/")[3];
    const t = useTranslations();

    const [hoveredIndex, setHoveredIndex] = useState(null);

    const handleMouseEnter = (index) => {
        setHoveredIndex(index);
    };

    const handleMouseLeave = () => {
        setHoveredIndex(null);
    };

    const swiperOptions = {
        autoplay: {
            delay: 3000,
            disableOnInteraction: false,
        },
        slidesPerView: 2.5,
        spaceBetween: 20,
        slidesPerGroup: 1,
        loop: subCategories && subCategories.length > 6,
        modules: [Autoplay, Navigation],
        breakpoints: {
            576: {
                slidesPerView: 3.5,
                spaceBetween: 20,
            },
            768: {
                slidesPerView: 4,
                spaceBetween: 30,
            },
            1200: {
                slidesPerView: 6,
                spaceBetween: 40,
            },
        },
    };

    function removeSpecialCharactersAndAmp(str) {
        if (!str) return "";
        let cleanedStr = str.replace(/&amp;/g, "");
        cleanedStr = cleanedStr.replace(/[^\w\s-]/g, "");
        cleanedStr = cleanedStr.replace(/\s+/g, " ").trim();
        return cleanedStr;
    }

    return (
        <section className="category-carousel container">
            {categoryName !== "collections" && (
                <div className="position-relative">
                    <Swiper
                        {...swiperOptions}
                        className="swiper-container js-swiper-slider sub-cat-video pb-4"
                    >
                        {subCategories?.map((elm, i) => {
                            const subcatSlug = removeSpecialCharactersAndAmp(elm.name)
                                .split(" ")
                                .join("-")
                                .toLowerCase();
                            const isActive = pathname.includes(`/${subcatSlug}`);

                            return (
                                <SwiperSlide
                                    key={i}
                                    className={`swiper-slide text-center ${
                                        hoveredIndex === i ? "is-hovered" : ""
                                    } ${isActive ? "is-active" : ""}`}
                                    style={{
                                        animation: `cat-fade-in-up 0.6s ease-out both ${
                                            i * 0.1
                                        }s`,
                                        zIndex: hoveredIndex === i ? 100 : 1,
                                    }}
                                >
                                    <Link
                                        href={`/${locale}/product-category/${removeSpecialCharactersAndAmp(
                                            categoryName
                                        )}/${subcatSlug}`}
                                        className={`shop-categories__item d-block mb-3 ${
                                            isActive ? "active-subcategory" : ""
                                        }`}
                                        onMouseEnter={() => handleMouseEnter(i)}
                                        onMouseLeave={handleMouseLeave}
                                    >
                                        <div className="video-globe-shell mx-auto">
                                            <span className="video-globe-shadow" aria-hidden="true" />
                                            <span className="video-globe-base" aria-hidden="true" />
                                            <span className="video-globe-outer" aria-hidden="true" />
                                            <div className="video-container rounded-circle overflow-hidden">
                                                <video
                                                    loading="lazy"
                                                    className="w-100 h-100 object-fit-cover"
                                                    autoPlay
                                                    loop
                                                    muted
                                                    playsInline
                                                >
                                                    <source
                                                        src={`${process.env.NEXT_PUBLIC_API_URL}storage/${elm.video}`}
                                                        type="video/mp4"
                                                    />
                                                </video>
                                                <span className="video-globe-snow" aria-hidden="true" />
                                                <span className="video-globe-sheen" aria-hidden="true" />
                                            </div>
                                            <svg
                                                className="video-globe-glare"
                                                viewBox="0 0 120 120"
                                                fill="none"
                                                aria-hidden="true"
                                            >
                                                {/* Curved top-left glass reflection arc */}
                                                <path
                                                    d="M21 48 C23 27, 40 14, 62 13"
                                                    stroke="rgba(255,255,255,0.88)"
                                                    strokeWidth="3.2"
                                                    strokeLinecap="round"
                                                />
                                                <path
                                                    d="M17 57 C17.5 53, 18.5 50, 19.5 47"
                                                    stroke="rgba(255,255,255,0.65)"
                                                    strokeWidth="2.4"
                                                    strokeLinecap="round"
                                                />
                                                {/* Subtle right-side rim glint */}
                                                <path
                                                    d="M101 44 C105 56, 105 70, 99 82"
                                                    stroke="rgba(255,255,255,0.52)"
                                                    strokeWidth="1.6"
                                                    strokeLinecap="round"
                                                />
                                            </svg>
                                        </div>
                                    </Link>
                                    <div className="text-center">
                                        <Link
                                            href={`/${locale}/product-category/${categoryName}/${subcatSlug}`}
                                            className={`menu-link fw-medium text-uppercase small ${
                                                isActive ? "text-primary-gold" : ""
                                            }`}
                                            style={{ letterSpacing: "0.05em" }}
                                        >
                                            {t(elm.name)}
                                        </Link>
                                    </div>
                                </SwiperSlide>
                            );
                        })}
                    </Swiper>
                </div>
            )}
        </section>
    );
}
