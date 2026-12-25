import type { Metadata } from "next";
import { Golos_Text } from "next/font/google";
import { SiteHeader } from "@/components/site-header";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const golos = Golos_Text({ subsets: ["cyrillic", "latin"], variable: "--font-golos" });

export const metadata: Metadata = {
  title: { default: "Запишись", template: "%s | Запишись" },
  description: "Онлайн-запись для небольшого бизнеса",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" className={golos.variable}>
      <body>
        <ToastProvider>
          <SiteHeader />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
