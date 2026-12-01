"use client";
import { Box, Container, Typography, Button } from "@mui/material";
import { motion } from "framer-motion";
import Image from "next/image";
import { useLocale } from "next-intl";
import { useRef, useState } from "react";

const BASE = "/assets/Corporate Gift Sets";

const translations = {
    en: {
        eyebrow: "",
        title: "Limited Stock Collection",
        subtitle:
            "A curated selection of premium fragrance gift sets available for corporate and bulk orders, subject to stock availability. ",
        badge: "Limited Stock",
        hover: "Hover to peek inside",
        tap: "Tap to peek inside",
        back: "Tap to go back",
        cta: "Request Inquiry",
        includes: "Includes",
        unit: "15ml",
        products: [
            {
                id: 1,
                name: "Corporate Travel Kit for Him",
                desc: "Elegance that travels with you, confidence in every moment. A perfect expression of luxury, style and sophistication.",
                includes: ["Bin Shaikh", "Marj", "Ignite Oud"],
                image: `${BASE}/product3.png`,
                hoverImage: `${BASE}/product3box.png`,
            },
            {
                id: 2,
                name: "Corporate Travel Kit for Her",
                desc: "Carry the essence of luxury wherever life takes you. A thoughtful fragrance gift that travels with elegance.",
                includes: ["Blush Noir", "Oud & Roses", "Rose Noir"],
                image: `${BASE}/product2.png`,
                hoverImage: `${BASE}/product2box.png`,
            },
            {
                id: 3,
                name: "Corporate Heart Gift Set for Him",
                desc: "Wrapped in elegance, presented straight from the heart. A beautiful gesture of appreciation and unforgettable fragrance.",
                includes: ["Blue by Ahmed", "Blue Oud", "Kaaf"],
                image: `${BASE}/product1.png`,
                hoverImage: `${BASE}/product1box.png`,
            },
            {
                id: 4,
                name: "Corporate Heart Gift Set for Her",
                desc: "Because the most beautiful gifts come straight from the heart. Celebrate every special moment with fragrance and elegance.",
                includes: ["Niswah", "Blush Noir", "Kaaf Pink"],
                image: `${BASE}/product4.png`,
                hoverImage: `${BASE}/product5.png`,
            },
        ],
    },
    ar: {
        eyebrow: "وصل حديثاً",
        title: "مجموعة التوقيع الجديدة",
        subtitle:
            "أحدث أطقم هدايا الشركات لدينا — علب على شكل قلب وعلب مخملية فاخرة، تضم كل منها ثلاثة عطور مختارة من أحمد المغربي. متاحة مع إمكانية وضع علامتك التجارية.",
        badge: "كمية محدودة",
        hover: "مرر للاطلاع على المحتوى",
        tap: "اضغط للاطلاع على المحتوى",
        back: "اضغط للعودة",
        cta: "طلب استفسار",
        includes: "يتضمن",
        unit: "15 مل",
        products: [
            {
                id: 1,
                name: "طقم السفر للشركات للرجال",
                desc: "أناقة ترافقك في سفرك، وثقة في كل لحظة. تعبير مثالي عن الفخامة والأناقة والرقي.",
                includes: ["بن شيخ", "مرج", "اغنايت عود"],
                image: `${BASE}/product3.png`,
                hoverImage: `${BASE}/product3box.png`,
            },
            {
                id: 2,
                name: "طقم السفر للشركات للنساء",
                desc: "احمل جوهر الفخامة أينما أخذتك الحياة. هدية عطرية مدروسة تسافر بأناقة.",
                includes: ["بلش نوار", "عود وورد", "روز نوار"],
                image: `${BASE}/product2.png`,
                hoverImage: `${BASE}/product2box.png`,
            },
            {
                id: 3,
                name: "طقم هدايا القلب للشركات للرجال",
                desc: "مغلّف بالأناقة ومقدَّم من القلب. لفتة تقدير جميلة وعطر لا يُنسى.",
                includes: ["بلو باي أحمد", "بلو عود", "كاف"],
                image: `${BASE}/product1.png`,
                hoverImage: `${BASE}/product1box.png`,
            },
            {
                id: 4,
                name: "طقم هدايا القلب للشركات للنساء",
                desc: "لأن أجمل الهدايا تأتي من القلب. احتفل بكل لحظة مميزة بالعطر والأناقة.",
                includes: ["نسوة", "بلش نوار", "كاف بينك"],
                image: `${BASE}/product4.png`,
                hoverImage: `${BASE}/product5.png`,
            },
        ],
    },
};

const ProductCard = ({ product, index, t, isRtl, onInquire }) => {
    const [hovered, setHovered] = useState(false);
    const pointerType = useRef("mouse");

    // Mouse: hover swaps the image. Touch/pen: a tap toggles it
    // (browsers fire a synthetic mouseenter on tap, so only real mouse events are used for hover).
    const handlers = {
        onPointerDown: (e) => {
            pointerType.current = e.pointerType;
        },
        onPointerEnter: (e) => {
            if (e.pointerType === "mouse") setHovered(true);
        },
        onPointerLeave: (e) => {
            if (e.pointerType === "mouse") setHovered(false);
        },
        onClick: () => {
            if (pointerType.current !== "mouse") setHovered((h) => !h);
        },
    };

    return (
        <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.6, delay: index * 0.1 }}
            style={{ height: "100%" }}
        >
            <Box
                {...handlers}
                sx={{
                    touchAction: "manipulation",
                    WebkitTapHighlightColor: "transparent",
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    backgroundColor: "#FFFFFF",
                    borderRadius: "12px",
                    overflow: "hidden",
                    border: "1px solid rgba(0,0,0,0.07)",
                    boxShadow: hovered
                        ? "0 12px 28px rgba(0,0,0,0.08)"
                        : "0 1px 3px rgba(0,0,0,0.04)",
                    transform: hovered ? "translateY(-3px)" : "translateY(0)",
                    transition: "all 0.3s ease",
                }}
            >
                {/* Image stage — closed box fades to open box on hover */}
                <Box sx={{ position: "relative", aspectRatio: "1 / 1", backgroundColor: "#fff" }}>
                    <Image
                        src={product.image}
                        alt={product.name}
                        fill
                        sizes="(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 25vw"
                        style={{
                            objectFit: "cover",
                            opacity: hovered ? 0 : 1,
                            transition: "opacity 0.5s ease",
                        }}
                    />
                    <Image
                        src={product.hoverImage}
                        alt={`${product.name} — open`}
                        fill
                        sizes="(max-width: 600px) 100vw, (max-width: 1200px) 50vw, 25vw"
                        style={{
                            objectFit: "cover",
                            opacity: hovered ? 1 : 0,
                            transition: "opacity 0.5s ease",
                        }}
                    />

                    <Box
                        sx={{
                            position: "absolute",
                            top: { xs: 10, md: 14 },
                            [isRtl ? "right" : "left"]: { xs: 10, md: 14 },
                            backgroundColor: "rgba(255,255,255,0.95)",
                            color: "#9A4A3C",
                            border: "1px solid #EBD3CC",
                            px: { xs: 1.3, md: 1.5 },
                            py: { xs: 0.45, md: 0.5 },
                            borderRadius: "999px",
                            fontSize: { xs: "0.62rem", md: "0.65rem" },
                            lineHeight: 1.2,
                            whiteSpace: "nowrap",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: { xs: "0.05em", md: "0.08em" },
                            fontFamily: "'Montserrat', sans-serif",
                            zIndex: 2,
                            display: "flex",
                            alignItems: "center",
                            gap: 0.7,
                            boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
                            "&::before": {
                                content: '""',
                                flexShrink: 0,
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                background: "#C2634F",
                                animation: "limitedDot 2.4s ease-in-out infinite",
                            },
                            "@keyframes limitedDot": {
                                "0%, 100%": { opacity: 1 },
                                "50%": { opacity: 0.25 },
                            },
                        }}
                    >
                        {t.badge}
                    </Box>

                    <Typography
                        sx={{
                            position: "absolute",
                            bottom: 10,
                            left: 0,
                            right: 0,
                            textAlign: "center",
                            fontSize: "0.65rem",
                            letterSpacing: "0.1em",
                            textTransform: "uppercase",
                            color: "rgba(0,0,0,0.45)",
                            fontFamily: "'Montserrat', sans-serif",
                            opacity: hovered ? 0 : 1,
                            transition: "opacity 0.3s",
                            display: { xs: "none", md: "block" },
                        }}
                    >
                        {t.hover}
                    </Typography>
                    <Typography
                        sx={{
                            position: "absolute",
                            bottom: 8,
                            left: 0,
                            right: 0,
                            textAlign: "center",
                            fontSize: "0.62rem",
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            color: "rgba(0,0,0,0.5)",
                            fontFamily: "'Montserrat', sans-serif",
                            display: { xs: "block", md: "none" },
                        }}
                    >
                        {hovered ? t.back : t.tap}
                    </Typography>
                </Box>

                {/* Details */}
                <Box
                    sx={{
                        p: { xs: 2.5, sm: 2, md: 3 },
                        display: "flex",
                        flexDirection: "column",
                        flexGrow: 1,
                        textAlign: isRtl ? "right" : "left",
                    }}
                >
                    <Box sx={{ width: 36, height: "2px", background: "#A88132", mb: 1.5, borderRadius: "2px" }} />
                    <Typography
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "1.2rem", sm: "1rem", md: "1.3rem" },
                            fontFamily: "'Playfair Display', serif",
                            mb: 1,
                            lineHeight: 1.25,
                        }}
                    >
                        {product.name}
                    </Typography>
                    <Typography
                        sx={{
                            color: "#5A5A5A",
                            fontSize: { xs: "0.85rem", sm: "0.75rem", md: "0.85rem" },
                            lineHeight: 1.6,
                            fontWeight: 300,
                            fontFamily: "'Montserrat', sans-serif",
                            mb: 1.5,
                        }}
                    >
                        {product.desc}
                    </Typography>
                    <Typography
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "0.8rem", sm: "0.7rem", md: "0.8rem" },
                            lineHeight: 1.6,
                            fontFamily: "'Montserrat', sans-serif",
                            mb: 2.5,
                            flexGrow: 1,
                        }}
                    >
                        <Box component="span" sx={{ color: "#A88132", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                            {t.includes}:
                        </Box>{" "}
                        {product.includes.map((item) => `${item} ${t.unit}`).join(" | ")}
                    </Typography>
                    <Button
                        fullWidth
                        onClick={(e) => {
                            e.stopPropagation();
                            onInquire(product.name);
                        }}
                        sx={{
                            backgroundColor: "#A88132",
                            color: "#FFFFFF",
                            py: { xs: 1.5, sm: 1.3 },
                            minHeight: 44,
                            fontSize: { xs: "0.78rem", sm: "0.7rem", md: "0.8rem" },
                            fontWeight: 600,
                            borderRadius: "50px",
                            textTransform: "uppercase",
                            letterSpacing: "0.1em",
                            fontFamily: "'Montserrat', sans-serif",
                            "&:hover": { backgroundColor: "#8C6A29" },
                        }}
                    >
                        {t.cta}
                    </Button>
                </Box>
            </Box>
        </motion.div>
    );
};

const CorporateFeaturedGifts = () => {
    const locale = useLocale();
    const isRtl = locale === "ar";
    const t = translations[locale] || translations.en;

    // Scrolls to the inquiry form and tells it which product was picked
    const handleInquire = (productName) => {
        window.dispatchEvent(
            new CustomEvent("corporate-inquiry-product", { detail: { productName } })
        );
        const form = document.getElementById("corporate-inquiry");
        if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    return (
        <Box
            id="new-collection"
            component="section"
            dir={isRtl ? "rtl" : "ltr"}
            sx={{
                py: { xs: 8, md: 12 },
                position: "relative",
                overflow: "hidden",
                backgroundColor: "#F5F1EA",
            }}
        >
            <Container maxWidth="xl" sx={{ position: "relative", zIndex: 1 }}>
                <Box sx={{ textAlign: "center", mb: { xs: 5, md: 8 } }}>
                    <Typography
                        variant="overline"
                        sx={{
                            color: "#A88132",
                            letterSpacing: "0.2em",
                            fontWeight: 500,
                            fontSize: { xs: "0.7rem", md: "0.85rem" },
                            display: "block",
                            mb: 2,
                            fontFamily: "'Montserrat', sans-serif",
                        }}
                    >
                        {t.eyebrow}
                    </Typography>
                    <Typography
                        variant="h2"
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "2rem", md: "3.5rem" },
                            fontWeight: 400,
                            fontFamily: "'Playfair Display', serif",
                            mb: 2,
                        }}
                    >
                        {t.title}
                    </Typography>
                    <Typography
                        sx={{
                            color: "#4A4A4A",
                            fontSize: { xs: "0.85rem", md: "1.05rem" },
                            maxWidth: "700px",
                            mx: "auto",
                            lineHeight: 1.7,
                            fontWeight: 300,
                            fontFamily: "'Montserrat', sans-serif",
                        }}
                    >
                        {t.subtitle}
                    </Typography>
                </Box>

                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" },
                        gap: { xs: 2.5, md: 3 },
                        maxWidth: { xs: 420, sm: "none" },
                        mx: "auto",
                    }}
                >
                    {t.products.map((product, index) => (
                        <ProductCard
                            key={product.id}
                            product={product}
                            index={index}
                            t={t}
                            isRtl={isRtl}
                            onInquire={handleInquire}
                        />
                    ))}
                </Box>
            </Container>
        </Box>
    );
};

export default CorporateFeaturedGifts;
