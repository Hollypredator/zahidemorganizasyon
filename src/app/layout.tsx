import type { Metadata } from "next";
import { Playfair_Display, Inter } from "next/font/google";
import "./globals.css";
import { getSettings } from "@/lib/site-data";

import { WebSiteSchema } from "@/components/seo/SchemaJsonLd";
import { CustomCode } from "@/components/seo/CustomCode";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"] });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const s = await getSettings();
  const siteName = s.siteName || "Zahidem Organizasyon";
  const description = s.seoDescription || "İstanbul'da söz & nişan, doğum günü, sünnet, açılış ve balon süsleme. Sultanbeyli merkezli ekiple 38 ilçede ücretsiz keşif ve kurulum.";
  const defaultTitle = s.seoTitle || `${siteName} | İstanbul Organizasyon Firması`;
  const logo = s.logo || "";

  return {
    title: { default: defaultTitle, template: `%s | ${siteName}` },
    description,
    metadataBase: new URL("https://www.zahidemorganizasyon.com"),
    alternates: { canonical: "/" },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: {
      type: "website",
      locale: "tr_TR",
      siteName,
      title: defaultTitle,
      description,
      url: "https://www.zahidemorganizasyon.com",
      ...(logo && { images: [{ url: logo, width: 512, height: 512, alt: siteName }] }),
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description,
      ...(logo && { images: [logo] }),
    },
    verification: { google: "google25ee5ff439ffbaa2" },
    other: {
      "geo.region": "TR-34",
      "geo.placename": "Sultanbeyli, İstanbul",
      "geo.position": "40.9611;29.2592",
      "ICBM": "40.9611, 29.2592",
    },
  };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const s = await getSettings();

  return (
    <html lang="tr" className={`${playfair.variable} ${inter.variable} h-full antialiased`}>
      <head>
        <WebSiteSchema />
        <meta name="geo.region" content="TR-34" />
        <meta name="geo.placename" content="Sultanbeyli, İstanbul" />
        <meta name="geo.position" content="40.9611;29.2592" />
        <meta name="ICBM" content="40.9611, 29.2592" />
        {s.favicon && (
          <>
            <link rel="icon" href={s.favicon} />
            <link rel="apple-touch-icon" href={s.logo || s.favicon} />
            <meta name="apple-mobile-web-app-title" content={s.siteName || "Zahidem"} />
            <meta name="theme-color" content="#D4AF37" />
          </>
        )}
        {s.googleAnalytics && (
          <script async src={`https://www.googletagmanager.com/gtag/js?id=${s.googleAnalytics}`} />
        )}
        {s.googleAnalytics && (
          <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${s.googleAnalytics}');` }} />
        )}
        <CustomCode html={s.customHeadEnabled === "0" ? "" : s.customHeadCode} id="head" />
      </head>
      <body className="min-h-full flex flex-col bg-background font-sans text-foreground">
        <CustomCode html={s.customBodyEnabled === "0" ? "" : s.customBodyCode} id="body" />
        {children}
      </body>
    </html>
  );
}
