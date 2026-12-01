"use client";
import { Box, Dialog, IconButton, Typography, Button } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import Image from "next/image";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";
import {
    UaeRibbonTopRight,
    UaeRibbonBottomLeft,
    UaeSkylineBackdrop,
} from "@/components/common/ProductCard";

const BASE = "/assets/Corporate Gift Sets";

const translations = {
    en: {
        badge: "UAE National Day",
        name: "Fakhr Al Watan",
        desc: "An expression of heritage, prestige and timeless generosity. A distinguished gift crafted to leave a lasting impression.",
        includes: "Includes",
        items: ["Dhen Al Oud Combodi 3ML", "Zukhruf 12ML"],
        cta: "Request Inquiry",
        close: "Close",
    },
    ar: {
        badge: "اليوم الوطني الإماراتي",
        name: "فخر الوطن",
        desc: "تعبير عن التراث والمكانة والكرم الخالد. هدية متميزة صُنعت لتترك انطباعاً لا يُنسى.",
        includes: "يتضمن",
        items: ["دهن العود كومبودي 3 مل", "زخرف 12 مل"],
        cta: "طلب استفسار",
        close: "إغلاق",
    },
};

const CorporatePromoPopup = () => {
    const locale = useLocale();
    const isRtl = locale === "ar";
    const t = translations[locale] || translations.en;
    const [open, setOpen] = useState(false);
    const [showInside, setShowInside] = useState(false);

    // Opens on every page load / refresh, shortly after the page renders
    useEffect(() => {
        const timer = setTimeout(() => setOpen(true), 1200);
        return () => clearTimeout(timer);
    }, []);

    // Alternate between closed and open box while the popup is visible
    useEffect(() => {
        if (!open) return;
        const interval = setInterval(() => setShowInside((v) => !v), 3000);
        return () => clearInterval(interval);
    }, [open]);

    const handleClose = () => setOpen(false);

    const handleInquire = () => {
        handleClose();
        window.dispatchEvent(
            new CustomEvent("corporate-inquiry-product", { detail: { productName: t.name } })
        );
        // wait for the dialog to unmount so scrolling isn't blocked
        setTimeout(() => {
            const form = document.getElementById("corporate-inquiry");
            if (form) form.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 150);
    };

    return (
        <Dialog
            open={open}
            onClose={handleClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                dir: isRtl ? "rtl" : "ltr",
                sx: {
                    position: "relative",
                    isolation: "isolate",
                    borderRadius: { xs: "12px", md: "16px" },
                    m: { xs: 2, md: 4 },
                    overflow: "hidden",
                    // Same surface as the UAE National Day product card
                    background:
                        "radial-gradient(ellipse 88% 68% at 50% 36%, #ffffff 0%, #fdfbf6 54%, #f6efe2 100%)",
                    border: "1px solid rgba(196,168,114,0.55)",
                    boxShadow: "0 24px 60px rgba(120,96,52,0.25)",
                    "& .pc__uae-ribbon-tr": {
                        position: "absolute",
                        top: 0,
                        right: 0,
                        width: { xs: 90, md: 150 },
                        height: "auto",
                        pointerEvents: "none",
                        zIndex: 4,
                    },
                    "& .pc__uae-ribbon-bl": {
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        width: { xs: 60, md: 96 },
                        height: "auto",
                        pointerEvents: "none",
                        zIndex: 2,
                    },
                    "& .pc__uae-skyline": {
                        position: "absolute",
                        bottom: 0,
                        left: 0,
                        right: 0,
                        display: "flex",
                        alignItems: "flex-end",
                        justifyContent: "center",
                        pointerEvents: "none",
                        zIndex: 0,
                        overflow: "hidden",
                    },
                    "& .pc__uae-skyline-img": {
                        display: "block",
                        width: "104%",
                        maxWidth: "none",
                        height: "auto",
                        opacity: 0.34,
                        mixBlendMode: "multiply",
                        userSelect: "none",
                    },
                    // Mirror the flag corners for RTL so they stay at the outer edges
                    ...(isRtl && {
                        "& .pc__uae-ribbon-tr": {
                            position: "absolute",
                            top: 0,
                            left: 0,
                            right: "auto",
                            width: { xs: 90, md: 150 },
                            height: "auto",
                            transform: "scaleX(-1)",
                            pointerEvents: "none",
                            zIndex: 4,
                        },
                        "& .pc__uae-ribbon-bl": {
                            position: "absolute",
                            bottom: 0,
                            right: 0,
                            left: "auto",
                            width: { xs: 60, md: 96 },
                            height: "auto",
                            transform: "scaleX(-1)",
                            pointerEvents: "none",
                            zIndex: 2,
                        },
                    }),
                },
            }}
        >
            <UaeSkylineBackdrop />
            <UaeRibbonTopRight />
            <UaeRibbonBottomLeft />

            <IconButton
                onClick={handleClose}
                aria-label={t.close}
                sx={{
                    position: "absolute",
                    top: 10,
                    [isRtl ? "right" : "left"]: 10,
                    zIndex: 5,
                    backgroundColor: "rgba(255,255,255,0.92)",
                    border: "1px solid rgba(196,168,114,0.45)",
                    color: "#1A1A1A",
                    "&:hover": { backgroundColor: "#fff" },
                }}
            >
                <CloseIcon fontSize="small" />
            </IconButton>

            <Box
                sx={{
                    position: "relative",
                    zIndex: 1,
                    display: "flex",
                    flexDirection: { xs: "column", md: "row" },
                    alignItems: "center",
                }}
            >
                {/* Image */}
                <Box
                    sx={{
                        position: "relative",
                        flex: { md: "0 0 48%" },
                        width: { xs: "100%", md: "auto" },
                        aspectRatio: { xs: "4 / 3", md: "1 / 1" },
                        mt: { xs: 5, md: 0 },
                    }}
                >
                    <Image
                        src={`${BASE}/product6.jpeg`}
                        alt={t.name}
                        fill
                        sizes="(max-width: 900px) 90vw, 450px"
                        style={{
                            objectFit: "contain",
                            mixBlendMode: "multiply",
                            opacity: showInside ? 0 : 1,
                            transition: "opacity 0.6s ease",
                        }}
                    />
                    <Image
                        src={`${BASE}/product6box.jpeg`}
                        alt={`${t.name} — open`}
                        fill
                        sizes="(max-width: 900px) 90vw, 450px"
                        style={{
                            objectFit: "contain",
                            mixBlendMode: "multiply",
                            opacity: showInside ? 1 : 0,
                            transition: "opacity 0.6s ease",
                        }}
                    />
                </Box>

                {/* Content */}
                <Box
                    sx={{
                        flex: 1,
                        p: { xs: 3, md: 5 },
                        pb: { xs: 8, md: 5 },
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        textAlign: isRtl ? "right" : "left",
                    }}
                >
                    <Box
                        sx={{
                            alignSelf: "flex-start",
                            background: "linear-gradient(135deg, #BF953F, #A88132)",
                            color: "#fff",
                            px: 2,
                            py: 0.6,
                            borderRadius: "999px",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            letterSpacing: "0.08em",
                            textTransform: "uppercase",
                            fontFamily: "'Montserrat', sans-serif",
                            boxShadow: "0 2px 8px rgba(168,129,50,0.3)",
                            mb: 2,
                        }}
                    >
                        {t.badge}
                    </Box>
                    <Typography
                        component="h2"
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "1.8rem", md: "2.4rem" },
                            fontWeight: 700,
                            fontFamily: "'Playfair Display', serif",
                            lineHeight: 1.15,
                            mb: 2,
                        }}
                    >
                        {t.name}
                    </Typography>
                    <Typography
                        sx={{
                            color: "#4A4A4A",
                            fontSize: { xs: "0.85rem", md: "0.95rem" },
                            lineHeight: 1.7,
                            fontWeight: 300,
                            fontFamily: "'Montserrat', sans-serif",
                            mb: 2.5,
                        }}
                    >
                        {t.desc}
                    </Typography>
                    <Typography
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "0.8rem", md: "0.88rem" },
                            lineHeight: 1.7,
                            fontFamily: "'Montserrat', sans-serif",
                            mb: 3.5,
                        }}
                    >
                        <Box
                            component="span"
                            sx={{ color: "#A88132", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}
                        >
                            {t.includes}:
                        </Box>{" "}
                        {t.items.join(" | ")}
                    </Typography>
                    <Button
                        onClick={handleInquire}
                        sx={{
                            alignSelf: { xs: "stretch", md: "flex-start" },
                            backgroundColor: "#A88132",
                            color: "#FFFFFF",
                            px: 5,
                            py: 1.4,
                            fontSize: "0.8rem",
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
        </Dialog>
    );
};

export default CorporatePromoPopup;
