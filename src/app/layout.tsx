import type { Metadata, Viewport } from "next";
import "@fontsource/dela-gothic-one/400.css";
import "@fontsource/dela-gothic-one/cyrillic-400.css";
import "@fontsource-variable/onest/wght.css";
import "./globals.css";
export const metadata: Metadata = { title: "Угадай хит — Music Show", description: "Музыкальное шоу для компании: телевизор — сцена, телефоны — кнопки" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07040f" };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="ru"><body>{children}</body></html>; }
