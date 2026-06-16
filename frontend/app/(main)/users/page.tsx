"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Header from "@/components/layout/Header";
import {
  CheckCircle,
  Edit,
  Loader2,
  Search,
  Shield,
  UserCheck,
  UserPlus,
  UserX,
  X,
  XCircle,
} from "lucide-react";
import {
  DEPARTMENT_OPTIONS,
  ROLE_COLORS,
  ROLE_DESCRIPTIONS,
  ROLE_OPTIONS,
  getRoleLabel,
} from "@/lib/roles";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface User {
  id: number;
  full_name: string;
  email: string;
  department: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface UserForm {
  full_name: string;
  email: string;
  password: string;
  department: string;
  role: string;
  is_active: boolean;
}

const emptyForm: UserForm = {
  full_name: "",
  email: "",
  password: "password123",
  department: "Accounting Department",
  role: "accountant",
  is_active: true,
};

async function getToken() {
  const stored = localStorage.getItem("schoolfinance_token");
  if (stored) return stored;

  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "admin@example.com", password: "password123" }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(data.detail || "Không thể đăng nhập admin");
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
  if (!res.ok) throw new Error(data?.detail || `API error ${res.status}`);
  return data as T;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function UserModal({
  initial,
  onClose,
  onSubmit,
  saving,
}: {
  initial: UserForm;
  onClose: () => void;
  onSubmit: (form: UserForm) => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<UserForm>(initial);
  const editing = Boolean(initial.email && !initial.password);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(form);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
      <form onSubmit={submit} className="w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-800">{editing ? "Sửa tài khoản" : "Thêm tài khoản"}</h3>
            <p className="mt-1 text-xs text-slate-500">Vai trò lưu bằng mã tiếng Anh, giao diện hiển thị tiếng Việt.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Họ tên</span>
            <input
              value={form.full_name}
              onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              required
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              disabled={editing}
              required
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"
            />
          </label>

          {!editing && (
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-500">Mật khẩu</span>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required
                minLength={6}
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Phòng ban</span>
            <input
              list="school-departments"
              value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="school-departments">
              {DEPARTMENT_OPTIONS.map((dept) => <option key={dept} value={dept} />)}
            </datalist>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Vai trò</span>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {ROLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">{ROLE_DESCRIPTIONS[form.role]}</p>
          </label>

          {editing && (
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300"
              />
              Tài khoản đang hoạt động
            </label>
          )}
        </div>

        <div className="mt-6 flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
            {editing ? "Lưu thay đổi" : "Tạo tài khoản"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Hủy
          </button>
        </div>
      </form>
    </div>
  );
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<UserForm | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await apiFetch<{ data: User[] }>("/users?limit=200");
      setUsers(data.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return users.filter((u) =>
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.department || "").toLowerCase().includes(q) ||
      getRoleLabel(u.role).toLowerCase().includes(q)
    );
  }, [search, users]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 3000);
  };

  const openEdit = (user: User) => {
    setModal({
      full_name: user.full_name,
      email: user.email,
      password: "",
      department: user.department || "",
      role: user.role,
      is_active: user.is_active,
    });
  };

  const submitUser = async (form: UserForm) => {
    try {
      setSaving(true);
      const existing = users.find((u) => u.email === form.email);
      if (existing) {
        await apiFetch<User>(`/users/${existing.id}`, {
          method: "PUT",
          body: JSON.stringify({
            full_name: form.full_name,
            department: form.department || null,
            role: form.role,
            is_active: form.is_active,
          }),
        });
        showToast("Đã cập nhật tài khoản");
      } else {
        await apiFetch<User>("/users", {
          method: "POST",
          body: JSON.stringify({
            full_name: form.full_name,
            email: form.email,
            password: form.password,
            department: form.department || null,
            role: form.role,
          }),
        });
        showToast("Đã tạo tài khoản");
      }
      setModal(null);
      await loadUsers();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (user: User) => {
    try {
      await apiFetch<User>(`/users/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      showToast(user.is_active ? "Đã khóa tài khoản" : "Đã mở tài khoản");
      await loadUsers();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Header title="Tài khoản và phân quyền phòng ban" />
      <main className="space-y-5 p-6">
        {toast && (
          <div className="fixed right-6 top-6 z-50 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-xl">
            {toast}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-48 max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên, email, phòng ban, vai trò..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            onClick={() => setModal(emptyForm)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" />
            Thêm tài khoản
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: "Tổng tài khoản", value: users.length, color: "text-blue-600", bg: "bg-blue-50" },
            { label: "Đang hoạt động", value: users.filter((u) => u.is_active).length, color: "text-emerald-600", bg: "bg-emerald-50" },
            { label: "Tạm khóa", value: users.filter((u) => !u.is_active).length, color: "text-slate-600", bg: "bg-slate-50" },
            { label: "Vai trò hệ thống", value: new Set(users.map((u) => u.role)).size, color: "text-purple-600", bg: "bg-purple-50" },
          ].map((stat) => (
            <div key={stat.label} className={`rounded-lg border border-slate-200 px-4 py-3 ${stat.bg}`}>
              <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
              <p className="mt-0.5 text-xs text-slate-500">{stat.label}</p>
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {["Họ tên", "Email", "Phòng ban", "Vai trò", "Trạng thái", "Ngày tạo", "Thao tác"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-5 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  Array.from({ length: 6 }).map((_, row) => (
                    <tr key={row}>
                      {Array.from({ length: 7 }).map((__, cell) => (
                        <td key={cell} className="px-5 py-4">
                          <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-sm text-slate-400">
                      Không có tài khoản phù hợp
                    </td>
                  </tr>
                ) : (
                  filtered.map((user) => (
                    <tr key={user.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                            {initials(user.full_name)}
                          </div>
                          <span className="font-medium text-slate-800">{user.full_name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-500">{user.email}</td>
                      <td className="max-w-[190px] px-5 py-4 text-slate-600">
                        <span className="block truncate">{user.department || "-"}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${ROLE_COLORS[user.role] || "bg-slate-100 text-slate-700"}`}>
                          <Shield className="h-3 w-3" />
                          {getRoleLabel(user.role)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        {user.is_active ? (
                          <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
                            <CheckCircle className="h-3.5 w-3.5" />
                            Hoạt động
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-medium text-slate-400">
                            <XCircle className="h-3.5 w-3.5" />
                            Tạm khóa
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-400">
                        {new Date(user.created_at).toLocaleDateString("vi-VN")}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEdit(user)}
                            title="Sửa"
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => toggleActive(user)}
                            title={user.is_active ? "Khóa" : "Mở khóa"}
                            className={`rounded-lg p-1.5 transition-colors ${
                              user.is_active
                                ? "text-slate-500 hover:bg-red-50 hover:text-red-600"
                                : "text-slate-500 hover:bg-emerald-50 hover:text-emerald-600"
                            }`}
                          >
                            {user.is_active ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
            Hiển thị {filtered.length} / {users.length} tài khoản
          </div>
        </div>
      </main>

      {modal && <UserModal initial={modal} onClose={() => setModal(null)} onSubmit={submitUser} saving={saving} />}
    </div>
  );
}
