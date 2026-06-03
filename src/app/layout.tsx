import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Eikaiwa Kids",
  description: "小中学生向けAI英会話アプリ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        {children}
        <footer className="bg-white px-4 py-3 text-center text-xs text-slate-500">
          <small>
            キャラクター「つくよみちゃん」© Rei Yumesaki （
            <a
              href="https://tyc.rei-yumesaki.net/"
              className="font-semibold text-rose-600 underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              つくよみちゃん公式
            </a>
            ）
          </small>
        </footer>
      </body>
    </html>
  );
}
