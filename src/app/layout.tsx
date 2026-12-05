import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ControlloInattivita } from "./controllo-inattivita";

export const metadata: Metadata = {
  title: "Campagna GPL",
  description: "Registro rifornimenti GPL per targa",
  robots: { index: false, follow: false },
  icons: { icon: "/icona.svg", apple: "/icona-192.png" },
  appleWebApp: { capable: true, title: "Campagna GPL", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b3a53",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-white text-zinc-900">
        <ControlloInattivita />
        {children}
      </body>
    </html>
  );
}
