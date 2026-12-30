"use client";
import React from "react";
import { useLocale } from "next-intl";
import "./NationalDayTerms.css";

const CONTENT = {
  en: {
    title: "Discounts & Offers",
    subtitle: "Terms & Conditions",
    intro:
      "Explore our current seasonal promotions at Ahmed Al Maghribi Perfumes, including the Moreeb Sale and complimentary gift offers. Please review the following Terms & Conditions carefully before completing your order.",
    sections: [
      {
        title: "Moreeb Sale – Flat 25% Off on Selected Products",
        points: [
          "A flat 25% discount applies exclusively to selected products participating in the Moreeb Sale promotion.",
          "Eligible products are clearly marked with a 25% Sale badge and show the promotional discounted price on the product listing and in your Cart.",
          "Products that do not carry the active 25% Sale badge are sold at their regular listed price and are excluded from this discount.",
          "Moreeb Sale flat 25% Off items are part of a separate promotional category and cannot be combined or stacked with Buy 2, Get 1 Free or other discount codes unless explicitly stated.",
          "This offer is valid only during the Moreeb Sale campaign period and strictly while promotional stock lasts.",
        ],
      },
      {
        title: "Buy 2, Get 1 Free – Select Your Complimentary Gift in Cart",
        points: [
          "This offer applies exclusively to selected products participating in the active Buy 2, Get 1 Free promotion.",
          "Add any 2 qualifying paid products from the Buy 2, Get 1 Free selection to your shopping cart to unlock 1 complimentary gift.",
          "Once you have added 2 qualifying products, you must open your Cart and manually select your complimentary gift from the available gift selection in the Cart gift picker before completing checkout.",
          "Complimentary gifts are not added automatically unless selected by you in the Cart; choosing to proceed without picking a gift forfeits the free item for that order.",
          "For every multiple of 2 qualifying paid products added (subject to per-product quantity and stock limits), the corresponding number of complimentary gifts can be selected while gift stocks last.",
          "Complimentary gifts have no cash alternative, cannot be exchanged for other products outside the designated gift list, and cannot be combined with the Moreeb Sale flat 25% Off or coupon discounts unless explicitly stated.",
        ],
      },
      {
        title: "Returns, Cancellations & Refunds on Promotional Orders",
        points: [
          "If a Buy 2, Get 1 Free order is cancelled or partially returned so that the remaining paid items fall below the 2-product requirement, the selected complimentary gift must also be returned unopened in its original sealed packaging (otherwise its full retail value will be deducted from any refund).",
          "Refunds for Moreeb Sale discounted items are calculated strictly based on the actual discounted amount paid at checkout.",
          "Please review our Return, Refund & Exchange Policy for full return eligibility and condition requirements.",
        ],
      },
      {
        title: "General Terms & Conditions",
        points: [
          "All discounts and complimentary gift offers apply to selected products only and are subject to stock availability.",
          "Separate promotional campaigns cannot be combined or stacked within the same item or order unless expressly indicated at checkout.",
          "Promotional pricing, gift pools, and campaign availability may vary by country store and currency.",
          "Ahmed Al Maghribi Perfumes reserves the right to modify, suspend, update complimentary gift options, or end any promotional offer at any time in accordance with applicable laws.",
          "If you experience any issue selecting your complimentary gift in the Cart or notice a pricing discrepancy before checkout, please contact our customer support team before placing your order.",
        ],
      },
    ],
    thanks:
      "Thank you for shopping the Moreeb Sale & Exclusive Offers with Ahmed Al Maghribi Perfumes.",
  },
  ar: {
    title: "الخصومات والعروض",
    subtitle: "الشروط والأحكام",
    intro:
      "اكتشف عروضنا الموسمية الحالية في عطور أحمد المغربي، بما في ذلك تخفيضات مرعب وعروض الهدايا المجانية. يُرجى قراءة الشروط والأحكام التالية بعناية قبل إتمام طلبك.",
    sections: [
      {
        title: "تخفيضات مرعب – خصم ثابت 25% على منتجات مختارة",
        points: [
          "يسري خصم ثابت بنسبة 25% حصرياً على المنتجات المختارة المشاركة في حملة تخفيضات مرعب.",
          "تظهر المنتجات المؤهلة بوضوح مع شارة الخصم (25%) ويتم احتساب السعر المخفض مباشرة في صفحة المنتج وسلة التسوق.",
          "المنتجات التي لا تحمل شارة خصم 25% تُباع بسعرها الأساسي المعتاد ولا يشملها هذا العرض.",
          "تندرج منتجات خصم 25% الثابت ضمن فئة ترويجية مستقلة، ولا يمكن دمجها مع عرض (اشترِ 2 واحصل على 1) أو أي قسائم خصم أخرى ما لم يُنص على خلاف ذلك.",
          "يسري العرض خلال فترة حملة تخفيضات مرعب فقط وحتى نفاد الكمية المخصصة.",
        ],
      },
      {
        title: "عرض اشترِ 2 واحصل على 1 مجاناً – اختيار الهدية المجانية من السلة",
        points: [
          "يسري هذا العرض حصرياً على المنتجات المختارة المشاركة في حملة (اشترِ 2 واحصل على 1 مجاناً).",
          "عند إضافة منتجين مؤهلين مدفوعين من العرض إلى سلة التسوق، تتأهل للحصول على هدية مجانية واحدة.",
          "بعد إضافة المنتجين المؤهلين، يجب عليك فتح سلة التسوق واختيار هديتك المجانية يدوياً من قائمة الهدايا المتاحة داخل السلة قبل إتمام الدفع.",
          "لا تُضاف الهدية المجانية تلقائياً دون اختيارها من السلة، وفي حال اختيار المتابعة بدون تحديد هدية يسقط حق الهدية لهذا الطلب.",
          "لكل مضاعفات منتجين مؤهلين (وفقاً لحدود الكمية المتاحة)، يمكنك اختيار عدد مماثل من الهدايا المجانية حسب توفر المخزون.",
          "الهدايا المجانية غير قابلة للاستبدال بمبلغ نقدي أو بمنتجات خارج قائمة الهدايا المحددة، ولا يُجمع هذا العرض مع خصم 25% أو قسائم الخصم الأخرى ما لم يُذكر خلاف ذلك.",
        ],
      },
      {
        title: "الاسترجاع والإلغاء للطلبات الترويجية",
        points: [
          "في حال إلغاء أو استرجاع جزء من طلب (اشترِ 2 واحصل على 1) بحيث يقل عدد المنتجات المدفوعة المتبقية عن منتجين، يجب إعادة الهدية المجانية غير مفتوحة وبحالتها الأصلية (وإلا سيتم خصم قيمتها الكاملة من المبلغ المسترد).",
          "يتم احتساب الاسترجاع لمنتجات تخفيضات مرعب وفق السعر الفعلي المدفوع بعد الخصم عند الشراء.",
          "تخضع جميع طلبات الاسترجاع والاستبدال للشروط العامة في سياسة الاسترجاع والاستبدال.",
        ],
      },
      {
        title: "الشروط والأحكام العامة",
        points: [
          "تطبق جميع العروض والخصومات على منتجات مختارة فقط وبحسب توفر المخزون.",
          "لا يمكن دمج العروض الترويجية المختلفة معاً ما لم يُذكر ذلك صراحةً عند الدفع.",
          "قد تختلف الأسعار الترويجية وقائمة الهدايا المجانية المتاحة حسب متجر الدولة والعملة.",
          "تحتفظ عطور أحمد المغربي بالحق في تعديل أو تحديث قائمة الهدايا أو إيقاف أي عرض ترويجي في أي وقت وفقاً للأنظمة المعمول بها.",
          "في حال واجهت أي صعوبة في اختيار الهدية المجانية من السلة أو لاحظت أي اختلاف في السعر قبل إتمام الطلب، يُرجى التواصل مع فريق خدمة العملاء قبل تأكيد الدفع.",
        ],
      },
    ],
    thanks:
      "شكراً لتسوقكم تخفيضات مرعب والعروض الحصرية مع عطور أحمد المغربي.",
  },
};

export default function NationalDayTerms() {
  const locale = useLocale();
  const isArabic = locale === "ar";
  const copy = isArabic ? CONTENT.ar : CONTENT.en;

  return (
    <main className="ndt" dir={isArabic ? "rtl" : "ltr"}>
      <h1 className="ndt__title">{copy.title}</h1>
      <p className="ndt__sub">{copy.subtitle}</p>
      <p className="ndt__intro">{copy.intro}</p>

      {copy.sections.map((section, i) => (
        <section className="ndt__section" key={section.title}>
          <h2 className="ndt__heading">
            {i + 1}. {section.title}
          </h2>
          <ul className="ndt__list">
            {section.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      ))}

      <p className="ndt__thanks">{copy.thanks}</p>
    </main>
  );
}
