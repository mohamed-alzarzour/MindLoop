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
  title: "MindLoop — Cultural Trivia Game | لعبة التحدي الثقافي",
  description:
    "Interactive Arabic & English cultural trivia game for party nights (shared-screen) and real-time online rooms.",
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
