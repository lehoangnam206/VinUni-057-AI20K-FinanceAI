import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SchoolFinance AI",
  description: "AI-supported school finance management for schools and universities",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
