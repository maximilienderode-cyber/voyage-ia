import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Body and search form: clean, modern geometric sans.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

// Titles: modern display grotesque.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AIV – Ton assistant IA de voyage",
  applicationName: "AIV",
  description: "3 lieux ouverts près de vous, choisis par l'IA parmi de vrais lieux, avec l'itinéraire.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#a8461d",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body className={`${jakarta.variable} ${bricolage.variable} antialiased`}>{children}</body>
    </html>
  );
}
