import type { Metadata } from "next";
import { Inter, Lora } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Truyện Chữ — Đọc truyện online",
  description: "Lưu trữ và đọc truyện chữ tiếng Việt không xao nhãng",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${inter.variable} ${lora.variable}`}>
      <body className="antialiased bg-[var(--background)] text-[var(--foreground)] font-sans">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
