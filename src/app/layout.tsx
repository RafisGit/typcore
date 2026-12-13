import type { Metadata } from "next";
import { Geist, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  VALID_THEME_IDS,
} from "@/lib/themes";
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

const VALID_THEME_JSON = JSON.stringify(VALID_THEME_IDS);
const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY
)});var id=raw==="serika-dark"?${JSON.stringify(
  DEFAULT_THEME_ID
)}:raw;var resolved=(id&&${VALID_THEME_JSON}.indexOf(id)!==-1)?id:${JSON.stringify(
  DEFAULT_THEME_ID
)};document.documentElement.dataset.theme=resolved;}catch(e){document.documentElement.dataset.theme=${JSON.stringify(
  DEFAULT_THEME_ID
)};}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME_ID}
      suppressHydrationWarning
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-bg-main text-text-active transition-colors duration-200 font-sans selection:bg-accent/25 selection:text-accent">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
