import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "여행화첩",
  description: "AI가 조사하고 그린 나만의 애니메이션 여행 화첩",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
