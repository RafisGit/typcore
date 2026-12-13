import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import { THEMES, THEME_STORAGE_KEY } from "@/lib/themes";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.AUTH_URL ??
  "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "typcore — minimalist typing test",
    template: "%s | typcore",
  },
  description:
    "A fast, distraction-free minimalist typing test engine with live WPM telemetry, custom themes, quotes, and verified leaderboards.",
  openGraph: {
    title: "typcore — minimalist typing test",
    description:
      "Test your typing speed with drift-free telemetry, smooth gliding caret, custom themes, and verified leaderboards.",
    type: "website",
    siteName: "typcore",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "typcore — minimalist typing test",
    description:
      "Fast, distraction-free typing test with live WPM telemetry and verified leaderboards.",
  },
};

const VALID_THEME_IDS = JSON.stringify(THEMES.map((t) => t.id));
const THEME_INIT_SCRIPT = `(function(){try{var id=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY
)});if(id&&${VALID_THEME_IDS}.indexOf(id)!==-1){document.documentElement.dataset.theme=id;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[var(--bg-color)] text-[var(--text-color)] font-sans selection:bg-[var(--main-color)]/25 selection:text-[var(--main-color)]">
        {children}
      </body>
    </html>
  );
}
