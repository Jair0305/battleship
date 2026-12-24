import type { Metadata } from "next";
import { Geist, Geist_Mono, Pixelify_Sans } from "next/font/google";
import "./globals.css";
import Header from "./components/Header";
import { SessionKeeper } from "./components/SessionKeeper";
import { GameShell } from "./components/nightly/primitives";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const pixel = Pixelify_Sans({ subsets: ["latin"], variable: "--font-pixel" });

export const metadata: Metadata = {
  title: { default: "Battleship | NightlyGames", template: "%s | Battleship" },
  description: "Battleship en NightlyGames: diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.",
};

/**
 * The server renders the entry for everybody because it does not know the session. With one stored, the entry
 * stays hidden until the page takes over: otherwise it would flash on every reload, also in the middle of a match.
 */
const HIDE_ENTRY = `try{if(sessionStorage.getItem("bship:session")||localStorage.getItem("bship:session"))document.documentElement.dataset.session=""}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: HIDE_ENTRY }} />
      </head>
      <body className={`${geist.variable} ${geistMono.variable} ${pixel.variable} bg-night font-ui text-night-text`}>
        <SessionKeeper />
        <GameShell nav={<Header />}>{children}</GameShell>
      </body>
    </html>
  );
}
