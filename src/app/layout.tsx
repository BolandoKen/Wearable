import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wearable",
  description:
    "AI-powered digital wardrobe and outfit recommendation web application",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
