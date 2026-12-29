import { buildStaticPageMetadata } from "@/utlis/seoHelper";
// import Loader from "@/components/loader/Loader";
import HomePage8 from "./(homes)/home-8/page";
import {useTranslations} from 'next-intl';

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const locale = resolvedParams?.locale || "en";

  return buildStaticPageMetadata({
    pageKey: "home",
    locale,
    path: "/",
    defaultTitle: "Buy Perfumes Online | Best Perfumes in UAE | Ahmed Al Maghribi Perfumes",
    defaultDesc: "Shop Ahmed Al Maghribi Perfumes in UAE Discover Premium Oriental Fragrance Collection with Oud Perfumes Gift Sets and Long Lasting Scents Buy Online Today",
  });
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
