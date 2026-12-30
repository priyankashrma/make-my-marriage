import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import "./globals.css";

const manrope = localFont({
  src: [
    { path: "./fonts/manrope-regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/manrope-semibold.ttf", weight: "600", style: "normal" },
  ],
  variable: "--font-manrope",
  display: "swap",
});
const newsreader = localFont({
  src: "./fonts/newsreader-medium.ttf",
  weight: "500",
  variable: "--font-newsreader",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Make My Marriage",
  description:
    "Wedding planning and guest coordination for modern Indian weddings.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${newsreader.variable}`}>
      <body>{children}</body>
    </html>
  );
}
