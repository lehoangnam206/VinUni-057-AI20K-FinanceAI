import type { Metadata } from "next";
import Sidebar from "@/components/layout/Sidebar";
import ChatbotWidget from "@/components/layout/ChatbotWidget";

export const metadata: Metadata = { title: "SchoolFinance AI" };

export default function MainLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <Sidebar />
      <div className="pl-64">
        <main className="min-h-screen">{children}</main>
      </div>
      <ChatbotWidget />
    </div>
  );
}
