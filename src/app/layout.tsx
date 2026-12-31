import type { Metadata, Viewport } from "next";
import "@fontsource-variable/unbounded/wght.css";
import "@fontsource-variable/golos-text/wght.css";
import "./globals.css";
export const metadata: Metadata = { title: "Новогодний угар — AI Show 2027", description: "Телевикторина для семьи и гостей: телевизор показывает шоу, телефоны отвечают.", robots: "noindex" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#06231f" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
