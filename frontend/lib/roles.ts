export type RoleCode =
  | "admin"
  | "principal"
  | "finance_manager"
  | "accountant"
  | "tuition_officer"
  | "procurement_officer"
  | "department_head"
  | "auditor";

export interface StoredUser {
  id: number;
  full_name: string;
  email: string;
  department?: string | null;
  role: RoleCode | string;
  is_active?: boolean;
  created_at?: string;
}

export const ROLE_LABELS: Record<string, string> = {
  admin: "Quản trị hệ thống",
  principal: "Ban giám hiệu / Hiệu trưởng",
  finance_manager: "Trưởng phòng tài chính - kế toán",
  accountant: "Nhân viên kế toán",
  tuition_officer: "Bộ phận học phí",
  procurement_officer: "Mua sắm / cơ sở vật chất",
  department_head: "Trưởng khoa / trưởng bộ phận",
  auditor: "Kiểm tra nội bộ",
};

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  admin: "Quản lý tài khoản, phân quyền, ngân sách và cấu hình hệ thống.",
  principal: "Xem tổng quan, theo dõi ngân sách và phê duyệt báo cáo.",
  finance_manager: "Quản lý ngân sách, cảnh báo, báo cáo và phân tích tài chính.",
  accountant: "Nhập dữ liệu thu chi, kiểm tra số liệu và xử lý cảnh báo.",
  tuition_officer: "Theo dõi học phí, khoản thu và dữ liệu thuộc phòng học phí.",
  procurement_officer: "Theo dõi chi mua sắm, sửa chữa, thiết bị và cơ sở vật chất.",
  department_head: "Xem ngân sách và tình hình tài chính của đơn vị phụ trách.",
  auditor: "Kiểm tra nội bộ, xem dữ liệu và đối chiếu sai lệch.",
};

export const ROLE_COLORS: Record<string, string> = {
  admin: "bg-purple-100 text-purple-700",
  principal: "bg-orange-100 text-orange-700",
  finance_manager: "bg-green-100 text-green-700",
  accountant: "bg-blue-100 text-blue-700",
  tuition_officer: "bg-cyan-100 text-cyan-700",
  procurement_officer: "bg-amber-100 text-amber-700",
  department_head: "bg-indigo-100 text-indigo-700",
  auditor: "bg-slate-100 text-slate-700",
};

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));

export const DEPARTMENT_OPTIONS = [
  "System Administration",
  "Board of Principals",
  "Finance and Accounting Office",
  "Accounting Department",
  "Tuition and Fees Office",
  "Facilities Management",
  "Academic Affairs Office",
  "Student Affairs Office",
  "Admissions Office",
  "Library and Learning Center",
  "Primary School Office",
  "Internal Audit",
];

export const NAV_ACCESS: Record<string, string[]> = {
  "/dashboard": [
    "admin",
    "principal",
    "finance_manager",
    "accountant",
    "tuition_officer",
    "procurement_officer",
    "department_head",
    "auditor",
  ],
  "/budgets": [
    "admin",
    "principal",
    "finance_manager",
    "accountant",
    "tuition_officer",
    "procurement_officer",
    "department_head",
    "auditor",
  ],
  "/upload": ["admin", "finance_manager", "accountant", "tuition_officer", "procurement_officer"],
  "/alerts": ["admin", "principal", "finance_manager", "accountant", "procurement_officer", "auditor"],
  "/ai-assistant": [
    "admin",
    "principal",
    "finance_manager",
    "accountant",
    "tuition_officer",
    "procurement_officer",
    "department_head",
    "auditor",
  ],
  "/reports": ["admin", "principal", "finance_manager", "accountant", "department_head", "auditor"],
  "/users": ["admin"],
};

export function normalizeRole(role?: string | null) {
  if (role === "finance_staff") return "accountant";
  if (role === "leader") return "principal";
  return role || "";
}

export function getRoleLabel(role?: string | null) {
  const normalized = normalizeRole(role);
  return normalized ? ROLE_LABELS[normalized] ?? normalized : "Chưa phân quyền";
}

export function canAccessPath(role: string | undefined | null, path: string) {
  const normalized = normalizeRole(role);
  if (!normalized) return false;
  return (NAV_ACCESS[path] ?? []).includes(normalized);
}

export function getStoredUser(): StoredUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("schoolfinance_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}
