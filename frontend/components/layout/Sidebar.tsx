"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  Bot,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutDashboard,
  School,
  Upload,
  Users,
} from "lucide-react";
import { canAccessPath, getRoleLabel, getStoredUser, type StoredUser } from "@/lib/roles";

const navItems = [
  { href: "/dashboard", label: "Tổng quan tài chính", icon: LayoutDashboard },
  { href: "/budgets", label: "Quản lý ngân sách", icon: ClipboardList },
  { href: "/upload", label: "Nhập dữ liệu thu chi", icon: Upload },
  { href: "/alerts", label: "Kiểm tra & cảnh báo", icon: Bell },
  { href: "/ai-assistant", label: "Chatbot tài chính AI", icon: Bot },
  { href: "/reports", label: "Báo cáo & phê duyệt", icon: FileText },
  { href: "/users", label: "Tài khoản & phân quyền", icon: Users },
];

export default function Sidebar() {
  const path = usePathname();
  const [user, setUser] = useState<StoredUser | null>(null);

  useEffect(() => {
    setUser(getStoredUser());
  }, []);

  const role = user?.role || "admin";
  const visibleNav = navItems.filter((item) => canAccessPath(role, item.href));
  const initials = (user?.full_name || "School Finance")
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-slate-900">
      <div className="flex items-center gap-3 border-b border-slate-700 px-6 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600">
          <School className="h-5 w-5 text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-white">SchoolFinance AI</p>
          <p className="text-xs text-slate-400">School Finance Ops</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNav.map(({ href, label, icon: Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all ${
                active
                  ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              <span className="flex-1">{label}</span>
              {active && <ChevronRight className="h-3 w-3 opacity-70" />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-700 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-xs font-bold text-white">
            {initials || "SF"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-white">{user?.full_name || "SchoolFinance User"}</p>
            <p className="truncate text-xs text-slate-400">{getRoleLabel(user?.role)}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
