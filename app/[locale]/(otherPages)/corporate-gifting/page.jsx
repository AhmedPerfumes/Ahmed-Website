import CorporateHero from "@/components/corporate/CorporateHero";
import CorporatePartnersSlider from "@/components/corporate/CorporatePartnersSlider";
import CorporateFestiveSlider from "@/components/corporate/CorporateFestiveSlider";
import CorporateMarquee from "@/components/corporate/CorporateMarquee";
import CorporateFeaturedGifts from "@/components/corporate/CorporateFeaturedGifts";
import CorporatePromoPopup from "@/components/corporate/CorporatePromoPopup";
import CorporateGiftSets from "@/components/corporate/CorporateGiftSets";
import CorporateBranding from "@/components/corporate/CorporateBranding";
import CorporateProcess from "@/components/corporate/CorporateProcess";
import CorporateContact from "@/components/corporate/CorporateContact";
import CorporateWedding from "@/components/corporate/CorporateWedding";
import CorporateCollections from "@/components/corporate/CorporateCollections";
import Header14 from "@/components/headers/Header14";
import Footer14 from "@/components/footers/Footer14";
import MobileFooter2 from "@/components/footers/MobileFooter2";

import Script from "next/script";


// export const metadata = {
//     title: "Corporate Perfume Gifts UAE | Branded Gift Sets - Ahmed Al Maghribi",
//     description:
//         "Luxury corporate perfume gift sets for companies in Dubai & UAE. Custom branding, bulk orders and UAE-wide delivery. Request a corporate quote today.",
//     openGraph: {
//         title: "Corporate Perfume Gifts UAE | Ahmed Al Maghribi",
//         description:
//             "Premium corporate perfume gift sets for businesses and organizations across the UAE. Custom branding, bulk orders and tailored corporate enquiries.",
//         images: ["/assets/Corporate Gift Sets/corporate gift set black square 01.jpg.jpeg"],
//     },
// };

export async function generateMetadata({ params }) {
  const { locale } = params;
  const isArabic = locale === "ar";

  const baseUrl = process.env.NEXT_PUBLIC_DEFAULT_ORIGIN || "https://ae.ahmedalmaghribi.com";
  const canonicalUrl = `${baseUrl}/${locale}/corporate-gifting`;

  return {
    metadataBase: new URL(baseUrl),
    title: isArabic
      ? "هدايا عطور للشركات في الإمارات | هدايا مخصصة – أحمد المغربي"
      : "Corporate Perfume Gifts UAE | Branded Gift Sets – Ahmed Al Maghribi",
    description: isArabic
      ? "هدايا عطور فاخرة للشركات في دبي والإمارات مع خيارات تخصيص الهوية والطلبات بالكميات والتوصيل داخل الدولة. اطلب عرض سعر للشركات اليوم."
      : "Luxury corporate perfume gift sets for companies in Dubai & UAE. Custom branding, bulk orders and UAE-wide delivery. Request a corporate quote today.",
    icons: {
      icon: "/assets/images/ahmed-favicon.png",
    },
    openGraph: {
      title: isArabic ? "هدايا عطور للشركات في الإمارات | أحمد المغربي"  : "Corporate Perfume Gifts UAE | Ahmed Al Maghribi",
      description:
        isArabic ?  "مجموعات هدايا عطور فاخرة مخصصة للشركات والمؤسسات في جميع أنحاء دولة الإمارات العربية المتحدة. نوفر خدمات وضع العلامة التجارية الخاصة، والطلبات بالجملة، وحلولاً مصممة خصيصاً لتلبية احتياجات الشركات." : "Premium corporate perfume gift sets for businesses and organizations across the UAE. Custom branding, bulk orders and tailored corporate enquiries.",
      url: canonicalUrl,
      siteName: "Ahmed Al Maghribi Perfumes UAE",
      images: [
        {
          url: `${baseUrl}/assets/Corporate Gift Sets/corporate gift set black square 01.jpg.jpeg`,
          width: 1200,
          height: 630,
          alt: "Corporate Perfume Gifts UAE – Ahmed Al Maghribi Perfumes",
        },
      ],
      locale: locale === "ar" ? "ar_AE" : "en_AE",
      type: "website",
    },
    alternates: {
      canonical: canonicalUrl,
      languages: {
        en: `${baseUrl}/en/corporate-gifting`,
        ar: `${baseUrl}/ar/corporate-gifting`,
        "x-default": `${baseUrl}/en/corporate-gifting`,
      },
    },
  };
}

const CorporateGiftingPage = ({ params }) => {
    const { locale } = params || {};
    const isArabic = locale === "ar";
    const jsonLd = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": "https://ae.ahmedalmaghribi.com/#organization",
                "name": isArabic
                ? "أحمد المغربي للعطور"
                : "Ahmed Al Maghribi Perfumes",
                "url": isArabic
                ? "https://ae.ahmedalmaghribi.com/ar"
                : "https://ae.ahmedalmaghribi.com/",
                "email": "corporate@ahmedalmaghribi.com",
                "telephone": "+971565010399",
                "contactPoint": {
                    "@type": "ContactPoint",
                    "contactType": isArabic
                    ? "استفسارات هدايا الشركات"
                    : "Corporate Enquiries",
                    "telephone": "+971565010399",
                    "email": "corporate@ahmedalmaghribi.com",
                    "areaServed": "AE",
                    "availableLanguage": ["English", "Arabic"]
                }
            },
            {
                "@type": "WebPage",
                "@id": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting#webpage`,
                "url": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting`,
                "name": isArabic
                    ? "هدايا عطور للشركات في الإمارات | هدايا مخصصة – أحمد المغربي"
                    : "Corporate Perfume Gifts UAE | Branded Gift Sets – Ahmed Al Maghribi",
                "description": isArabic
                    ? "هدايا عطور فاخرة للشركات في دبي والإمارات مع خيارات تخصيص الهوية والطلبات بالكميات. تواصل مع فريق هدايا الشركات للاستفسار وطلب عرض سعر."
                    : "Luxury corporate perfume gift sets for companies in Dubai & UAE. Custom branding, bulk orders and UAE-wide delivery. Request a corporate quote today.",
                "inLanguage": isArabic ? "ar-AE" : "en-AE",
                "about": {
                    "@id": "https://ae.ahmedalmaghribi.com/#organization"
                },
                "breadcrumb": {
                    "@id": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting#breadcrumb`
                }
            },
            {
                "@type": "Service",
                "@id": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting#service`,
                "name": isArabic ? "هدايا الشركات" : "Corporate Gifting",
                "serviceType": isArabic
                ? "هدايا عطور للشركات"
                : "Corporate Fragrance Gifting",
                "provider": {
                    "@id": "https://ae.ahmedalmaghribi.com/#organization"
                },
                "areaServed": {
                    "@type": "Country",
                    "name": isArabic
                        ? "الإمارات العربية المتحدة"
                        : "United Arab Emirates"
                },
                "url": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting`,
                "description": isArabic
                ? "حلول هدايا عطرية مخصصة للشركات والمؤسسات والجهات الحكومية. يمكن للعملاء المهتمين التواصل مع فريق هدايا الشركات عبر الهاتف أو واتساب أو البريد الإلكتروني أو نموذج الاستفسار على الموقع."
                : "Corporate fragrance gift solutions for businesses, institutions and government entities. Interested customers can contact the corporate team by phone, WhatsApp, email or website enquiry form."
            },
            {
                "@type": "BreadcrumbList",
                "@id": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting#breadcrumb`,
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": isArabic ? "الرئيسية" : "Home",
                        "item": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}`
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": isArabic ? "هدايا الشركات" : "Corporate Gifting",
                        "item": `https://ae.ahmedalmaghribi.com/${isArabic ? "ar" : "en"}/corporate-gifting`
                    }
                ]
            },
            {
                "@type": "ItemList",
                "name": isArabic
                ? "مجموعة هدايا الشركات محدودة الكمية"
                : "Limited Stock Corporate Gift Sets",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "item": {
                            "@type": "Product",
                            "name": isArabic
                            ? "طقم السفر للشركات للرجال 15 مل"
                            : "Corporate Travel Kit 15ML for Him",
                            "sku": "FGD02379",
                            "brand": {
                                "@type": "Brand",
                                "name": isArabic
                                ? "أحمد المغربي للعطور"
                                : "Ahmed Al Maghribi Perfumes"
                            }
                        }
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "item": {
                            "@type": "Product",
                            "name": isArabic
                            ? "طقم السفر للشركات للنساء 15 مل"
                            : "Corporate Travel Kit 15ML for Her",
                            "sku": "FGD02381",
                            "brand": {
                                "@type": "Brand",
                                "name": isArabic
                                ? "أحمد المغربي للعطور"
                                : "Ahmed Al Maghribi Perfumes"
                            }
                        }
                    },
                    {
                        "@type": "ListItem",
                        "position": 3,
                        "item": {
                            "@type": "Product",
                            "name": isArabic
                            ? "طقم هدايا القلب للشركات للرجال 15 مل"
                            : "Corporate Heart 15ML Gift Set for Him",
                            "sku": "FGD02382",
                            "brand": {
                                "@type": "Brand",
                                "name": isArabic
                                ? "أحمد المغربي للعطور"
                                : "Ahmed Al Maghribi Perfumes"
                            }
                        }
                    },
                    {
                        "@type": "ListItem",
                        "position": 4,
                        "item": {
                            "@type": "Product",
                            "name": isArabic
                            ? "طقم هدايا القلب للشركات للنساء 15 مل"
                            : "Corporate Heart 15ML Gift Set for Her",
                            "sku": "FGD02383",
                            "brand": {
                                "@type": "Brand",
                                "name": isArabic
                                ? "أحمد المغربي للعطور"
                                : "Ahmed Al Maghribi Perfumes"
                            }
                        }
                    },
                    {
                        "@type": "ListItem",
                        "position": 5,
                        "item": {
                            "@type": "Product",
                            "name": isArabic
                            ? "طقم هدايا فخر الوطن للشركات"
                            : "Corporate Gift Set Fakhr Al Watan",
                            "sku": "FGD02388",
                            "brand": {
                                "@type": "Brand",
                                "name": isArabic
                                ? "أحمد المغربي للعطور"
                                : "Ahmed Al Maghribi Perfumes"
                            }
                        }
                    }
                ]
            }
        ]
    }

    return (
        <>
            <Script
                id="corporate-gifting-schema-ldjson"
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
            />

            <main>
                <div className="page-wrapper pt-0 min-vh-100 d-flex flex-column">
                    <Header14/>

                {/* Promo popup — this page only */}
                <CorporatePromoPopup />

                {/* 1. Hero — headline + description + stats */}
                <CorporateHero />

                {/* 1.5. New collection — highlighted product grid with inquiry CTA */}
                <CorporateFeaturedGifts />

                {/* 2.2. Festive slider — Ramadan, Eid Al Fitr, Eid Al Adha, Diwali, Christmas */}
                <CorporateFestiveSlider />
                {/* 2. Partner slider — Travel, Hajj & Umrah, Bank */}
                <CorporatePartnersSlider />




                

                {/* 2.5. Company logos continuous marquee */}
                <CorporateMarquee />

                {/* 3. Dedicated Wedding Section */}
                <CorporateWedding />

                {/* 3.6. Collections — Specialized collections with content */}
                <CorporateCollections />

                {/* 4. Occasions table + Customized Branding features */}
                {/* <CorporateBranding /> */}

                {/* 5. How it works — 4 step process */}
                <CorporateProcess />

                {/* 6. Corporate inquiry form + contact details */}
                <CorporateContact />

                <footer>
                        {/* Desktop Footer */}
                        <section className="d-none d-lg-block border-top">
                        <Footer14 />
                        </section>
                
                        {/* Mobile Footer */}
                        <section className="d-block d-lg-none bg-dark pt-5 pb-4">
                        <div className="container">
                            <MobileFooter2   />
                        </div>
                        </section>
                    </footer>
                </div>
            </main>
        </>
    );
};

export default CorporateGiftingPage;