import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/providers/AppProvider";
import { Navbar } from "@/components/Navbar";
import { EmailVerifyBanner } from "@/components/EmailVerifyBanner";

export const metadata: Metadata = {
  metadataBase: new URL("https://mindloop.moha5o.me"),
  title: "MindLoop — منصة الألعاب الجماعية والتحدي الثقافي",
  description:
    "8 ألعاب جماعية حية و119 فئة ثقافية متخصصة — العب على شاشة واحدة أو التلفزيون + جوالات الـ QR أو أونلاين مع أصدقائك.",
  openGraph: {
    title: "MindLoop — منصة الألعاب الجماعية والتحدي الثقافي",
    description:
      "8 ألعاب جماعية حية و119 فئة ثقافية متخصصة — تحدي الفئات، سباق الحروف، خلية الحروف، كود نيمز والمزيد!",
    url: "https://mindloop.moha5o.me",
    siteName: "MindLoop",
    images: [{ url: "/images/modes/hero-trailer.jpg", width: 1200, height: 630 }],
    locale: "ar_AR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
        />
      </head>
      <body className="antialiased">
        <AppProvider>
          <Navbar />
          <EmailVerifyBanner />
          <main className="min-h-[calc(100vh-4rem)]">{children}</main>
        </AppProvider>
      </body>
    </html>
  );
}
