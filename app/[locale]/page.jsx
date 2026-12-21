// import Loader from "@/components/loader/Loader";
import HomePage8 from "./(homes)/home-8/page";
import {useTranslations} from 'next-intl';

export async function generateMetadata({ params }) {
  const { locale } = params;
  const isArabic = locale === "ar";

  return {
    title: isArabic
      ? "اشترِ أفضل العطور العربية عبر الإنترنت | عطور في دبي"
      : "Buy the Best Arabic Perfumes Online | Perfumes in Dubai",
    description: isArabic
      ? "اشترِ أفضل العطور العربية أونلاين من أحمد المغربي في الإمارات. تصفح العود والبخور والزيوت العطرية المركزة وأطقم الهدايا، واختر عطورك المفضلة في دبي."
      : "Buy the best Arabic perfumes online at Ahmed Al Maghribi UAE. Browse oud, bakhoor, concentrated oils and gift sets. Find your favourite perfumes in Dubai.",
    icons: {
      icon: "/assets/images/ahmed-favicon.png",
    },
  };
}

export default function Home() {
  const t = useTranslations();
  return (
    <>
    {/* <Loader/> */}
      {/* <h1>{t('title')}</h1> */}
      <HomePage8 />
    </>
  );
}
