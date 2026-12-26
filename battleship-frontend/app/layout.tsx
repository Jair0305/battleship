import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./styles/nightly.css";
import "./styles/game.css";
import "./globals.css";
import Header from "./components/Header";
import { SessionKeeper } from "./components/SessionKeeper";
import { Opening } from "./components/ui";
import { PAGE_COLOR } from "./lib/site";
import { Sound } from "./sound/Sound";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const metadata: Metadata = {
  metadataBase: new URL("https://battleship.nightly.mx"),
  title: { default: "Battleship | NightlyGames", template: "%s | Battleship" },
  description: "Battleship en NightlyGames: diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.",
  openGraph: { siteName: "NightlyGames", locale: "es_MX", type: "website" },
};

export const viewport: Viewport = { themeColor: PAGE_COLOR };

/**
 * The server renders the entry for everybody because it does not know the session. With one stored, this mark hides
 * the entry until the page takes over (see globals.css): otherwise it would flash on every reload, also in the
 * middle of a match.
 */
const HIDE_ENTRY = `try{if(sessionStorage.getItem("bship:session")||localStorage.getItem("bship:session"))document.documentElement.dataset.session=""}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={geist.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HIDE_ENTRY }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <Opening except="^/juego/" />
        <Sound />
        <SessionKeeper />
        <Header />
        {children}
      </body>
    </html>
  );
}
