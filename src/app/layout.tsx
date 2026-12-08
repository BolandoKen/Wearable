import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { WardrobeProvider } from "@/context/WardrobeContext";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Wearable",
  description:
    "AI-powered digital wardrobe and outfit recommendation web application",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <WardrobeProvider>{children}</WardrobeProvider>
      </body>
    </html>
  );
}
