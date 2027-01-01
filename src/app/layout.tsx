import type { Metadata, Viewport } from "next";
import "@fontsource/yeseva-one/400.css";
import "@fontsource/yeseva-one/cyrillic-400.css";
import "@fontsource-variable/onest/wght.css";
import "./globals.css";
export const metadata: Metadata = { title: "Поле чудес — Party Show", description: "Барабан, буквы и призы для компании: телевизор показывает, телефоны играют" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#06104a" };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="ru"><body>{children}</body></html>; }
