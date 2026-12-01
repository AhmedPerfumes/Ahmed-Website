"use client";
import { Box, Dialog, IconButton, Typography, Button } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import Image from "next/image";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

const BASE = "/assets/Corporate Gift Sets";
const SESSION_KEY = "corporate-promo-popup-seen";

const translations = {
    en: {
        eyebrow: "Featured Gift Set",
        name: "Fakhr Al Watan",
        desc: "An expression of heritage, prestige and timeless generosity. A distinguished gift crafted to leave a lasting impression.",
        includes: "Includes",
        items: ["Dhen Al Oud Combodi 3ML", "Zukhruf 12ML"],
        cta: "Request Inquiry",
        close: "Close",
    },
    ar: {
        eyebrow: "طقم هدايا مميز",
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

    // Open once per browser session, shortly after the page loads
    useEffect(() => {
        let seen = false;
        try {
            seen = sessionStorage.getItem(SESSION_KEY) === "1";
        } catch (e) {}
        if (seen) return;
        const timer = setTimeout(() => setOpen(true), 1500);
        return () => clearTimeout(timer);
    }, []);

    // Alternate between closed and open box while the popup is visible
    useEffect(() => {
        if (!open) return;
        const interval = setInterval(() => setShowInside((v) => !v), 3000);
        return () => clearInterval(interval);
    }, [open]);

    const handleClose = () => {
        setOpen(false);
        try {
            sessionStorage.setItem(SESSION_KEY, "1");
        } catch (e) {}
    };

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
                    borderRadius: "16px",
                    backgroundColor: "#FAF8F5",
                    overflow: "hidden",
                    m: { xs: 2, md: 4 },
                    boxShadow: "0 24px 60px rgba(0,0,0,0.18)",
                },
            }}
        >
            <IconButton
                onClick={handleClose}
                aria-label={t.close}
                sx={{
                    position: "absolute",
                    top: 10,
                    [isRtl ? "left" : "right"]: 10,
                    zIndex: 3,
                    backgroundColor: "rgba(255,255,255,0.9)",
                    color: "#1A1A1A",
                    "&:hover": { backgroundColor: "#fff" },
                }}
            >
                <CloseIcon fontSize="small" />
            </IconButton>

            <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" } }}>
                {/* Image */}
                <Box
                    sx={{
                        position: "relative",
                        flex: { md: "0 0 50%" },
                        aspectRatio: { xs: "4 / 3", md: "1 / 1" },
                        backgroundColor: "#fff",
                    }}
                >
                    <Image
                        src={`${BASE}/product6.jpeg`}
                        alt={t.name}
                        fill
                        sizes="(max-width: 900px) 90vw, 450px"
                        style={{
                            objectFit: "contain",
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
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "center",
                        textAlign: isRtl ? "right" : "left",
                    }}
                >
                    <Typography
                        sx={{
                            color: "#A88132",
                            letterSpacing: "0.2em",
                            fontWeight: 500,
                            fontSize: "0.75rem",
                            textTransform: "uppercase",
                            mb: 1.5,
                            fontFamily: "'Montserrat', sans-serif",
                        }}
                    >
                        {t.eyebrow}
                    </Typography>
                    <Typography
                        component="h2"
                        sx={{
                            color: "#1A1A1A",
                            fontSize: { xs: "1.8rem", md: "2.4rem" },
                            fontWeight: 400,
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
