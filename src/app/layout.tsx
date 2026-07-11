import type { Metadata } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";
import { ToastHost } from "@/components/Toast";

const serif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  variable: "--font-serif",
  display: "swap"
});

const sans = Inter({
  subsets: ["latin"],
  weight: ["200", "300", "400", "500"],
  variable: "--font-sans",
  display: "swap"
});

export const metadata: Metadata = {
  title: "DA'SOUL — Core memories",
  description:
    "A vibrant, growing folder for the photos and clips we made together. Add what's worth keeping.",
  openGraph: {
    title: "DA'SOUL",
    description: "Core memories, saved together.",
    type: "website"
  }
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased">
        {children}
        <ToastHost />
      </body>
    </html>
  );
}
