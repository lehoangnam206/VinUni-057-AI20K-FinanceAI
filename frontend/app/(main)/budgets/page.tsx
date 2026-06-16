"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  ClipboardList,
  Save,
  Target,
  Trash2,
  X,
} from "lucide-react";
import Header from "@/components/layout/Header";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const LIMIT = 50;

type BudgetStatus = "active" | "locked" | "archived";

interface Budget {
  id: number;
  month: string;
  department: string;
  category: string;
  allocated_amount: number;
  actual_amount: number;
  remaining_amount: number;
  utilization_percent: number;
  status: BudgetStatus;
  notes: string | null;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

interface BudgetSummary {
  total_allocated: number;
  total_actual: number;
  total_remaining: number;
  utilization_percent: number;
  over_budget_count: number;
  active_budget_count: number;
  archived_budget_count: number;
}

interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
}

interface BudgetForm {
  month: string;
  department: string;
  category: string;
  allocated_amount: string;
  status: BudgetStatus;
  notes: string;
}

const DEPARTMENTS = [
  "Academic Affairs Office",
  "Tuition and Fees Office",
  "Admissions Office",
  "Student Affairs Office",
  "Library and Learning Center",
  "Facilities Management",
  "Faculty of Education",
  "Primary School Office",
];

const CATEGORIES = [
  "Teacher Payroll",
  "Tuition Revenue",
  "Scholarships",
  "Classroom Supplies",
  "Learning Equipment",
  "Campus Maintenance",
  "Meal Program",
  "Student Activities",
  "Library Resources",
];

const STATUS_CONFIG: Record<BudgetStatus, { label: string; badge: string }> = {
  active:   { label: "Đang dùng", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  locked:   { label: "Đã khóa",   badge: "bg-blue-50 text-blue-700 border-blue-200" },
  archived: { label: "Lưu trữ",   badge: "bg-slate-100 text-slate-600 border-slate-200" },
};

const emptyForm: BudgetForm = {
  month: "2024-03",
  department: "Academic Affairs Office",
  category: "Teacher Payroll",
  allocated_amount: "",
  status: "active",
  notes: "",
};

const fmtVND = (n: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(n);

const fmtShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return n.toFixed(0);
};

async function getToken(): Promise<string> {
  const stored = localStorage.getItem("schoolfinance_token");
  if (stored) return stored;

  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "manager@example.com", password: "password123" }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.detail || "Đăng nhập thất bại");
  }
  localStorage.setItem("schoolfinance_token", data.access_token);
  return data.access_token;
}

async function apiFetch<T>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const token = await getToken();
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API}${path}`, { ...options, headers });
  if (res.status === 401 && retry) {
    localStorage.removeItem("schoolfinance_token");
    return apiFetch<T>(path, options, false);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.detail || `API error ${res.status}`);
  }
  return data as T;
}

function usageColor(percent: number) {
  if (percent > 100) return "bg-red-500";
  if (percent >= 85) return "bg-amber-500";
  return "bg-emerald-500";
}

function metricTone(kind: "allocated" | "actual" | "remaining" | "risk") {
  if (kind === "allocated") return "bg-blue-50 text-blue-700 border-blue-100";
  if (kind === "actual") return "bg-amber-50 text-amber-700 border-amber-100";
  if (kind === "remaining") return "bg-emerald-50 text-emerald-700 border-emerald-100";
  return "bg-red-50 text-red-700 border-red-100";
}

function MetricCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  loading,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  tone: "allocated" | "actual" | "remaining" | "risk";
  loading?: boolean;
}) {
  const color = metricTone(tone);
  return (
    <div className={`bg-white border rounded-lg p-4 shadow-sm ${color}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500">{label}</p>
          {loading ? (
            <div className="mt-3 h-7 w-28 animate-pulse rounded bg-slate-200" />
          ) : (
            <p className="mt-1 truncate text-2xl font-bold text-slate-900">{value}</p>
          )}
          {!loading && sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
        </div>
        <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border ${color}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export default function BudgetsPage() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [meta, setMeta] = useState<PaginationMeta>({ total: 0, page: 1, limit: LIMIT });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<BudgetForm>(emptyForm);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const [filterMonth, setFilterMonth] = useState("");
  const [filterDept, setFilterDept] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterStatus, setFilterStatus] = useState("");

  const totalPages = useMemo(() => Math.max(1, Math.ceil(meta.total / LIMIT)), [meta.total]);
  const hasFilter = filterMonth || filterDept || filterCategory || filterStatus;

  const showToast = (type: "success" | "error", msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3500);
  };

  const buildQs = useCallback(() => {
    const qs = new URLSearchParams();
    if (filterMonth) qs.set("month", filterMonth);
    if (filterDept) qs.set("department", filterDept);
    if (filterCategory) qs.set("category", filterCategory);
    if (filterStatus) qs.set("status", filterStatus);
    qs.set("page", String(page));
    qs.set("limit", String(LIMIT));
    return qs.toString();
  }, [filterMonth, filterDept, filterCategory, filterStatus, page]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const listQs = buildQs();
      const summaryQs = new URLSearchParams(listQs);
      summaryQs.delete("page");
      summaryQs.delete("limit");

      const [budgetList, budgetSummary] = await Promise.all([
        apiFetch<{ data: Budget[]; meta: PaginationMeta }>(`/budgets?${listQs}`),
        apiFetch<BudgetSummary>(`/budgets/summary?${summaryQs.toString()}`),
      ]);
      setBudgets(budgetList.data);
      setMeta(budgetList.meta);
      setSummary(budgetSummary);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [buildQs]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const clearFilters = () => {
    setFilterMonth("");
    setFilterDept("");
    setFilterCategory("");
    setFilterStatus("");
    setPage(1);
  };

  const submitBudget = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(form.allocated_amount);
    if (!form.month || !form.department.trim() || !form.category.trim() || Number.isNaN(amount)) {
      showToast("error", "Thiếu dữ liệu ngân sách");
      return;
    }

    const payload = {
      month: form.month,
      department: form.department.trim(),
      category: form.category.trim(),
      allocated_amount: amount,
      status: form.status,
      notes: form.notes.trim() || null,
    };

    try {
      setSaving(true);
      if (editingId) {
        await apiFetch<Budget>(`/budgets/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        showToast("success", "Đã cập nhật ngân sách");
      } else {
        await apiFetch<Budget>("/budgets", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast("success", "Đã tạo ngân sách");
      }
      resetForm();
      await loadData();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      showToast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (budget: Budget) => {
    setEditingId(budget.id);
    setForm({
      month: budget.month,
      department: budget.department,
      category: budget.category,
      allocated_amount: String(budget.allocated_amount),
      status: budget.status,
      notes: budget.notes ?? "",
    });
  };

  const deleteBudget = async (budget: Budget) => {
    if (!window.confirm(`Xóa ngân sách ${budget.month} / ${budget.department} / ${budget.category}?`)) {
      return;
    }
    try {
      await apiFetch<{ message: string }>(`/budgets/${budget.id}`, { method: "DELETE" });
      showToast("success", "Đã xóa ngân sách");
      await loadData();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      showToast("error", msg);
    }
  };

  const updateFilter = (setter: (value: string) => void, value: string) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header title="Quản lý ngân sách trường học" />

      <main className="mx-auto max-w-screen-2xl space-y-6 p-6">
        {toast && (
          <div
            className={`fixed right-6 top-6 z-50 flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium shadow-xl ${
              toast.type === "success"
                ? "border-emerald-500 bg-emerald-600 text-white"
                : "border-red-500 bg-red-600 text-white"
            }`}
          >
            {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            <span>{toast.msg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            label="Ngân sách được duyệt"
            value={fmtVND(summary?.total_allocated ?? 0)}
            sub={fmtShort(summary?.total_allocated ?? 0)}
            icon={ClipboardList}
            tone="allocated"
            loading={loading}
          />
          <MetricCard
            label="Đã sử dụng cho trường"
            value={fmtVND(summary?.total_actual ?? 0)}
            sub={`${(summary?.utilization_percent ?? 0).toFixed(1)}%`}
            icon={Target}
            tone="actual"
            loading={loading}
          />
          <MetricCard
            label="Còn lại"
            value={fmtVND(summary?.total_remaining ?? 0)}
            sub={fmtShort(summary?.total_remaining ?? 0)}
            icon={CheckCircle2}
            tone="remaining"
            loading={loading}
          />
          <MetricCard
            label="Vượt ngân sách"
            value={String(summary?.over_budget_count ?? 0)}
            sub={`${summary?.active_budget_count ?? 0} đang dùng`}
            icon={AlertTriangle}
            tone="risk"
            loading={loading}
          />
        </div>

        {summary && !loading && (
          <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-slate-700">Tỷ lệ sử dụng ngân sách trường</p>
              <span className={`text-sm font-bold ${summary.utilization_percent > 100 ? "text-red-600" : "text-emerald-600"}`}>
                {summary.utilization_percent.toFixed(1)}%
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100">
              <div
                className={`h-3 rounded-full transition-all ${usageColor(summary.utilization_percent)}`}
                style={{ width: `${Math.min(summary.utilization_percent, 100)}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-xs text-slate-500">
              <span>{fmtShort(summary.total_actual)}</span>
              <span>{fmtShort(summary.total_allocated)}</span>
            </div>
          </section>
        )}

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <Filter className="h-4 w-4" />
                  Bộ lọc
                </span>
                <input
                  type="month"
                  value={filterMonth}
                  onChange={(e) => updateFilter(setFilterMonth, e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <select
                  value={filterDept}
                  onChange={(e) => updateFilter(setFilterDept, e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tất cả đơn vị trường</option>
                  {DEPARTMENTS.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
                </select>
                <select
                  value={filterCategory}
                  onChange={(e) => updateFilter(setFilterCategory, e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tất cả khoản mục</option>
                  {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => updateFilter(setFilterStatus, e.target.value)}
                  className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="active">Đang dùng</option>
                  <option value="locked">Đã khóa</option>
                  <option value="archived">Lưu trữ</option>
                </select>
                {hasFilter && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                    Xóa lọc
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                Làm mới
              </button>
            </div>

            {error && (
              <div className="m-5 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    {["Kỳ", "Đơn vị trường", "Khoản mục", "Phân bổ", "Đã dùng", "Còn lại", "Tỷ lệ", "Trạng thái", ""].map((h) => (
                      <th key={h} className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index}>
                        {Array.from({ length: 9 }).map((__, cell) => (
                          <td key={cell} className="px-4 py-3">
                            <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : budgets.length === 0 ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="flex flex-col items-center justify-center gap-3 py-16 text-slate-400">
                          <ClipboardList className="h-12 w-12 opacity-40" />
                          <p className="text-sm font-medium">Chưa có ngân sách trường học</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    budgets.map((budget) => {
                      const status = STATUS_CONFIG[budget.status] ?? STATUS_CONFIG.active;
                      const over = budget.remaining_amount < 0;
                      return (
                        <tr key={budget.id} className="hover:bg-slate-50">
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600">{budget.month}</td>
                          <td className="max-w-[180px] px-4 py-3 font-medium text-slate-800">
                            <span className="block truncate">{budget.department}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex max-w-[140px] truncate rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                              {budget.category}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-700">{fmtShort(budget.allocated_amount)}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600">{fmtShort(budget.actual_amount)}</td>
                          <td className={`whitespace-nowrap px-4 py-3 text-right font-semibold ${over ? "text-red-600" : "text-emerald-600"}`}>
                            {fmtShort(budget.remaining_amount)}
                          </td>
                          <td className="min-w-32 px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-20 rounded-full bg-slate-100">
                                <div
                                  className={`h-2 rounded-full ${usageColor(budget.utilization_percent)}`}
                                  style={{ width: `${Math.min(budget.utilization_percent, 100)}%` }}
                                />
                              </div>
                              <span className="w-12 text-right text-xs font-semibold text-slate-600">
                                {budget.utilization_percent.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${status.badge}`}>
                              {status.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(budget)}
                                title="Sửa"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteBudget(budget)}
                                title="Xóa"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <p className="text-xs text-slate-500">
                {meta.total === 0 ? "0" : `${(page - 1) * LIMIT + 1}-${Math.min(page * LIMIT, meta.total)}`} / {meta.total}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Trước
                </button>
                <span className="text-xs text-slate-500">Trang {page} / {totalPages}</span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Sau
                </button>
              </div>
            </div>
          </div>

          <form onSubmit={submitBudget} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-800">
                  {editingId ? "Sửa ngân sách" : "Tạo ngân sách"}
                </h2>
                <p className="text-xs text-slate-500">ID {editingId ?? "mới"}</p>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  title="Hủy sửa"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Kỳ ngân sách</span>
                <input
                  type="month"
                  value={form.month}
                  onChange={(e) => setForm((f) => ({ ...f, month: e.target.value }))}
                  required
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Đơn vị trường</span>
                <input
                  list="budget-departments"
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                  required
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <datalist id="budget-departments">
                  {DEPARTMENTS.map((dept) => <option key={dept} value={dept} />)}
                </datalist>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Khoản mục</span>
                <input
                  list="budget-categories"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  required
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <datalist id="budget-categories">
                  {CATEGORIES.map((category) => <option key={category} value={category} />)}
                </datalist>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Số tiền ngân sách được duyệt</span>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={form.allocated_amount}
                  onChange={(e) => setForm((f) => ({ ...f, allocated_amount: e.target.value }))}
                  required
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Trạng thái</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as BudgetStatus }))}
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="active">Đang dùng</option>
                  <option value="locked">Đã khóa</option>
                  <option value="archived">Lưu trữ</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-500">Ghi chú</span>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={4}
                  className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingId ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {editingId ? "Lưu" : "Tạo"}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
                Xóa
              </button>
            </div>
          </form>
        </section>
      </main>
    </div>
  );
}
