"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Eye, EyeOff, Lock, Mail, School } from "lucide-react";
import { ROLE_COLORS, getRoleLabel } from "@/lib/roles";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const DEFAULT_ACCOUNTS = [
  { email: "admin@example.com", role: "admin" },
  { email: "principal@example.com", role: "principal" },
  { email: "manager@example.com", role: "finance_manager" },
  { email: "accountant@example.com", role: "accountant" },
  { email: "tuition@example.com", role: "tuition_officer" },
  { email: "procurement@example.com", role: "procurement_officer" },
  { email: "department.head@example.com", role: "department_head" },
  { email: "auditor@example.com", role: "auditor" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("manager@example.com");
  const [password, setPassword] = useState("password123");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError("Email hoặc mật khẩu không đúng.");
        setLoading(false);
        return;
      }
      const data = await res.json();
      localStorage.setItem("schoolfinance_token", data.access_token);
      localStorage.setItem("schoolfinance_user", JSON.stringify(data.user));
      router.push("/dashboard");
    } catch {
      setError("Không thể kết nối đến server. Hãy kiểm tra backend đang chạy.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="relative w-full max-w-lg">
        <div className="mb-8 text-center">
          <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 shadow-lg shadow-blue-600/40">
            <School className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white">SchoolFinance AI</h1>
          <p className="mt-1 text-sm text-slate-400">Quản lý tài chính, kế toán và ngân sách trường học</p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/10 p-8 shadow-2xl backdrop-blur-xl">
          <h2 className="mb-6 text-xl font-semibold text-white">Đăng nhập</h2>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-300">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  required
                  className="w-full rounded-xl border border-white/20 bg-white/10 py-3 pl-10 pr-4 text-sm text-white placeholder-slate-500 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-300">Mật khẩu</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="password123"
                  required
                  className="w-full rounded-xl border border-white/20 bg-white/10 py-3 pl-10 pr-10 text-sm text-white placeholder-slate-500 transition focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 font-medium text-white shadow-lg shadow-blue-600/30 transition-all duration-200 hover:bg-blue-500 disabled:bg-blue-800"
            >
              {loading ? (
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
              ) : (
                <>
                  <span>Đăng nhập</span>
                  <ChevronRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Tài khoản mặc định, mật khẩu: <span className="font-mono text-white">password123</span>
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DEFAULT_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                onClick={() => {
                  setEmail(account.email);
                  setPassword("password123");
                }}
                className="group rounded-lg border border-white/10 bg-white/5 p-2.5 text-left transition-all hover:bg-white/10"
              >
                <span className={`mb-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_COLORS[account.role]}`}>
                  {getRoleLabel(account.role)}
                </span>
                <p className="truncate text-xs text-slate-400 transition-colors group-hover:text-white">{account.email}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
