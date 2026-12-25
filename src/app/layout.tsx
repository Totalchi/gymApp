import { TestMonitor } from "@/components/FieldTest";
import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource/barlow-condensed/latin-700.css";
import "./globals.css";
import { UnitProvider } from "@/components/UnitProvider";
import { NavigationNudge } from "@/components/NavigationNudge";

import { LangProvider } from "@/components/LangProvider";
import { BottomNav } from "@/components/BottomNav";
import { AppUpdater } from "@/components/AppUpdater";
import { getLang, getUnit } from "@/lib/serverLang";

export const metadata: Metadata = {
  title: "GymApp",
  description:
    "Build weekly training routines with push/pull/legs days, sets, reps, weight and automatic RIR.",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-180.png",
  },
  appleWebApp: {
    capable: true,
    title: "GymApp",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#090b10",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Zet het thema vóór de eerste paint (voorkomt flikkering).
const themeScript = `(function(){try{var t=localStorage.getItem('theme');if(t==='light')document.documentElement.classList.add('light');}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Resolve the unit per signed-in account. Shared devices can switch users.
  const [lang, unit] = await Promise.all([getLang(), getUnit()]);

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <LangProvider lang={lang}>
          <UnitProvider unit={unit}>
            <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
            <BottomNav />
            <AppUpdater />
            <NavigationNudge />
            <TestMonitor />
          </UnitProvider>
        </LangProvider>
      </body>
    </html>
  );
}
