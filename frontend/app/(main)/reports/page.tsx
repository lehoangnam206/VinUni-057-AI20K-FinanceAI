"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Header from "@/components/layout/Header";
import {
  AlertCircle,
  Check,
  CheckCircle,
  ChevronDown,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileEdit,
  FileText,
  RefreshCw,
  X,
} from "lucide-react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const ALL_PERIODS = "all-periods";
const ALL_TYPES = "all-types";

type ReportType = "monthly" | "quarterly" | "annual" | "custom";

interface Report {
  id: number;
  report_title: string;
  report_period: string | null;
  report_type: ReportType;
  content: string | null;
  status: string;
  created_by: number | null;
  reviewed_by: number | null;
  approved_by: number | null;
  created_at: string;
  approved_at: string | null;
}

interface PeriodsResponse {
  monthly: string[];
  quarterly: string[];
  annual: string[];
}

interface StoredUser {
  id: number;
  role: string;
  full_name?: string;
  email?: string;
}

const EMPTY_PERIODS: PeriodsResponse = { monthly: [], quarterly: [], annual: [] };

const STATUS_STYLES: Record<string, string> = {
  approved: "bg-emerald-100 text-emerald-700",
  reviewed: "bg-blue-100 text-blue-700",
  draft: "bg-slate-100 text-slate-600",
};

const STATUS_LABELS: Record<string, string> = {
  approved: "Đã duyệt",
  reviewed: "Đã rà soát",
  draft: "Bản nháp",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  approved: <CheckCircle className="h-3 w-3" />,
  reviewed: <Clock className="h-3 w-3" />,
  draft: <FileEdit className="h-3 w-3" />,
};

const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  monthly: "Báo cáo tháng",
  quarterly: "Báo cáo quý",
  annual: "Báo cáo năm",
  custom: "Tùy chỉnh",
};

const FILTER_TYPES: Array<ReportType | typeof ALL_TYPES> = [
  ALL_TYPES,
  "monthly",
  "quarterly",
  "annual",
  "custom",
];

const CREATE_TYPES: ReportType[] = ["monthly", "quarterly", "annual"];
const REPORT_CREATE_ROLES = new Set(["admin", "principal", "finance_manager", "accountant"]);
const REPORT_REVIEW_ROLES = new Set(["admin", "principal", "finance_manager"]);
const REPORT_APPROVE_ROLES = new Set(["admin", "principal"]);

function getStoredUser(): StoredUser | null {
  try {
    const raw = localStorage.getItem("schoolfinance_user");
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

async function getToken() {
  const stored = localStorage.getItem("schoolfinance_token");
  if (stored) return stored;

  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "manager@example.com", password: "password123" }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(data.detail || "Đăng nhập thất bại");
  localStorage.setItem("schoolfinance_token", data.access_token);
  localStorage.setItem("schoolfinance_user", JSON.stringify(data.user));
  return data.access_token as string;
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
    const detail = data?.detail;
    const message = typeof detail === "string" ? detail : data?.message || `API error ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <span key={index}>{part}</span>;
  });
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="max-w-none text-slate-700">
      {content.split("\n").map((line, i) => {
        if (line.startsWith("# ")) {
          return <h1 key={i} className="mb-4 text-xl font-bold text-slate-900">{line.slice(2)}</h1>;
        }
        if (line.startsWith("## ")) {
          return <h2 key={i} className="mb-2 mt-5 text-base font-semibold text-slate-800">{line.slice(3)}</h2>;
        }
        if (line.startsWith("- ")) {
          return (
            <p key={i} className="mb-1 flex gap-2 text-sm text-slate-600">
              <span className="text-slate-400">•</span>
              <span>{renderInline(line.slice(2))}</span>
            </p>
          );
        }
        if (line.startsWith("|")) {
          return <p key={i} className="whitespace-pre-wrap font-mono text-xs leading-6 text-slate-500">{line}</p>;
        }
        return line ? <p key={i} className="mb-1 text-sm text-slate-600">{renderInline(line)}</p> : <br key={i} />;
      })}
    </div>
  );
}

function typeLabel(type: ReportType | typeof ALL_TYPES) {
  return type === ALL_TYPES ? "Tất cả loại" : REPORT_TYPE_LABELS[type];
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("vi-VN");
}

export default function ReportsPage() {
  const [filterPeriod, setFilterPeriod] = useState(ALL_PERIODS);
  const [filterType, setFilterType] = useState<ReportType | typeof ALL_TYPES>(ALL_TYPES);
  const [draftType, setDraftType] = useState<ReportType>("monthly");
  const [draftPeriod, setDraftPeriod] = useState("");
  const [periods, setPeriods] = useState<PeriodsResponse>(EMPTY_PERIODS);
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [user, setUser] = useState<StoredUser | null>(() => getStoredUser());
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadReports = useCallback(async () => {
    const data = await apiFetch<{ data: Report[] }>("/reports?limit=100");
    setReports(data.data);
    setSelectedId((current) => {
      if (current && data.data.some((report) => report.id === current)) return current;
      return data.data[0]?.id ?? null;
    });
  }, []);

  const loadPeriods = useCallback(async () => {
    const data = await apiFetch<PeriodsResponse>("/reports/periods");
    setPeriods(data);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      await Promise.all([loadReports(), loadPeriods()]);
      setUser(getStoredUser());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [loadPeriods, loadReports]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll();
  }, [loadAll]);

  const draftPeriodOptions = useMemo(() => {
    if (draftType === "monthly") return periods.monthly;
    if (draftType === "quarterly") return periods.quarterly;
    if (draftType === "annual") return periods.annual;
    return [];
  }, [draftType, periods]);
  const effectiveDraftPeriod = draftPeriodOptions.includes(draftPeriod)
    ? draftPeriod
    : draftPeriodOptions[0] ?? "";

  const filterPeriods = useMemo(() => {
    const values = new Set(reports.map((report) => report.report_period).filter(Boolean) as string[]);
    return [ALL_PERIODS, ...Array.from(values).sort().reverse()];
  }, [reports]);

  const filtered = useMemo(() => {
    return reports.filter((report) => {
      if (filterPeriod !== ALL_PERIODS && report.report_period !== filterPeriod) return false;
      if (filterType !== ALL_TYPES && report.report_type !== filterType) return false;
      return true;
    });
  }, [filterPeriod, filterType, reports]);

  const selected = filtered.find((report) => report.id === selectedId) ?? filtered[0] ?? null;
  const role = user?.role || "";
  const canCreate = REPORT_CREATE_ROLES.has(role);
  const canReview = Boolean(selected && selected.status === "draft" && REPORT_REVIEW_ROLES.has(role));
  const canApprove = Boolean(selected && selected.status === "reviewed" && REPORT_APPROVE_ROLES.has(role));
  const canReject = Boolean(selected && selected.status !== "draft" && REPORT_REVIEW_ROLES.has(role));

  const handleGenerate = async () => {
    if (!effectiveDraftPeriod) {
      setError("Chưa có kỳ dữ liệu thật để tạo báo cáo.");
      return;
    }

    setGenerating(true);
    setError("");
    try {
      const report = await apiFetch<Report>("/ai/generate-report", {
        method: "POST",
        body: JSON.stringify({ period: effectiveDraftPeriod, report_type: draftType, departments: [] }),
      });
      await Promise.all([loadReports(), loadPeriods()]);
      setSelectedId(report.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  };

  const review = async (report: Report) => {
    try {
      setError("");
      const updated = await apiFetch<Report>(`/reports/${report.id}/review`, {
        method: "POST",
        body: JSON.stringify({ comment: "" }),
      });
      await loadReports();
      setSelectedId(updated.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const approve = async (report: Report) => {
    try {
      setError("");
      const updated = await apiFetch<Report>(`/reports/${report.id}/approve`, {
        method: "POST",
        body: JSON.stringify({ comment: "" }),
      });
      await loadReports();
      setSelectedId(updated.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const reject = async (report: Report) => {
    try {
      setError("");
      await apiFetch<{ message: string }>(`/reports/${report.id}/reject`, {
        method: "POST",
        body: JSON.stringify({ comment: "" }),
      });
      await loadReports();
      setSelectedId(report.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(selected?.content || "").then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleDownload = () => {
    if (!selected?.content) return;
    const filename = `${selected.report_title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}.md`;
    const blob = new Blob([selected.content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename || "bao-cao.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header title="Báo cáo & phê duyệt" />
      <main className="space-y-6 p-6">
        {error && (
          <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              value={filterPeriod}
              onChange={(e) => setFilterPeriod(e.target.value)}
              className="cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-4 pr-10 text-sm text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {filterPeriods.map((option) => (
                <option key={option} value={option}>
                  {option === ALL_PERIODS ? "Tất cả kỳ" : option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as ReportType | typeof ALL_TYPES)}
              className="cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-4 pr-10 text-sm text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {FILTER_TYPES.map((option) => (
                <option key={option} value={option}>
                  {typeLabel(option)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-3">
            <div className="relative">
              <select
                value={draftType}
                onChange={(e) => setDraftType(e.target.value as ReportType)}
                disabled={!canCreate}
                className="cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-4 pr-10 text-sm text-slate-700 shadow-sm disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {CREATE_TYPES.map((option) => (
                  <option key={option} value={option}>
                    {REPORT_TYPE_LABELS[option]}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>

            <div className="relative">
              <select
              value={effectiveDraftPeriod}
                onChange={(e) => setDraftPeriod(e.target.value)}
                disabled={!canCreate || draftPeriodOptions.length === 0}
                className="min-w-32 cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white py-2 pl-4 pr-10 text-sm text-slate-700 shadow-sm disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {draftPeriodOptions.length === 0 ? (
                  <option value="">Chưa có dữ liệu</option>
                ) : (
                  draftPeriodOptions.map((option) => <option key={option}>{option}</option>)
                )}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>

            <button
              onClick={handleGenerate}
              disabled={generating || !canCreate || !effectiveDraftPeriod}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
            >
              {generating ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Đang tạo...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4" />
                  Tạo Báo Cáo
                </>
              )}
            </button>

            <button
              onClick={loadAll}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:text-slate-400"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Làm mới
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm xl:col-span-2">
            <div className="border-b border-slate-100 px-5 py-4">
              <h3 className="font-semibold text-slate-700">Danh sách báo cáo</h3>
              <p className="mt-0.5 text-xs text-slate-400">{filtered.length} báo cáo</p>
            </div>
            <div className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, index) => (
                  <div key={index} className="px-5 py-4">
                    <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                    <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-200" />
                  </div>
                ))
              ) : filtered.length === 0 ? (
                <div className="px-5 py-16 text-center text-sm text-slate-400">
                  Chưa có báo cáo nào trong hệ thống
                </div>
              ) : (
                filtered.map((report) => (
                  <button
                    key={report.id}
                    onClick={() => setSelectedId(report.id)}
                    className={`w-full px-5 py-4 text-left transition-colors hover:bg-slate-50 ${
                      selected?.id === report.id ? "border-l-2 border-blue-500 bg-blue-50" : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800">{report.report_title}</p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {report.report_period || "-"} · {formatDate(report.created_at)}
                        </p>
                      </div>
                      <span className={`flex flex-shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[report.status] ?? STATUS_STYLES.draft}`}>
                        {STATUS_ICONS[report.status] ?? STATUS_ICONS.draft}
                        {STATUS_LABELS[report.status] || report.status}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm xl:col-span-3">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div>
                    <h3 className="font-semibold text-slate-800">{selected.report_title}</h3>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Kỳ {selected.report_period || "-"} · {REPORT_TYPE_LABELS[selected.report_type] || selected.report_type}
                    </p>
                  </div>
                  <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[selected.status] ?? STATUS_STYLES.draft}`}>
                    {STATUS_ICONS[selected.status] ?? STATUS_ICONS.draft}
                    {STATUS_LABELS[selected.status] || selected.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3">
                  {canReview && (
                    <button
                      onClick={() => review(selected)}
                      className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Rà soát
                    </button>
                  )}
                  {canApprove && (
                    <button
                      onClick={() => approve(selected)}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Duyệt
                    </button>
                  )}
                  {canReject && (
                    <button
                      onClick={() => reject(selected)}
                      className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Từ chối
                    </button>
                  )}
                  <button
                    onClick={handleCopy}
                    disabled={!selected.content}
                    className="ml-auto flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Đã sao chép
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Sao chép
                      </>
                    )}
                  </button>
                  <button
                    onClick={handleDownload}
                    disabled={!selected.content}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Xuất file
                  </button>
                </div>

                <div className="max-h-[520px] overflow-y-auto p-5">
                  {selected.content ? (
                    <MarkdownContent content={selected.content} />
                  ) : (
                    <div className="py-16 text-center text-sm text-slate-400">Báo cáo chưa có nội dung</div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-center text-slate-400">
                <FileText className="h-12 w-12 opacity-40" />
                <p className="text-sm font-medium">Chưa có báo cáo nào được chọn</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
