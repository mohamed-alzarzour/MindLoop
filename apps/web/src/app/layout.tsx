import type { Metadata } from "next";
import { Cairo, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/providers/AppProvider";
import { Navbar } from "@/components/Navbar";
import { EmailVerifyBanner } from "@/components/EmailVerifyBanner";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
  weight: ["400", "500", "600", "700", "800", "900"],
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
});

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
    <html
      lang="ar"
      dir="rtl"
      className={`${cairo.variable} ${jakarta.variable}`}
      suppressHydrationWarning
    >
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
