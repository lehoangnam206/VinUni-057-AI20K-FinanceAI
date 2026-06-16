// lib/mockData.ts - Mock data for the school finance MVP

export const MONTHS = ["2024-01","2024-02","2024-03","2024-04","2024-05","2024-06"];

export const DEPARTMENTS = [
  "Academic Affairs Office",
  "Tuition and Fees Office",
  "Student Affairs Office",
  "Library and Learning Center",
  "Facilities Management",
  "Primary School Office",
];

// KPI summary
export const kpiData = {
  totalRevenue:     1_842_500_000,
  totalExpense:     1_315_800_000,
  totalBudget:      1_600_000_000,
  budgetUsed:       1_315_800_000,
  budgetRemaining:    284_200_000,
  budgetUtilization:   82.24,
};

// Monthly fee/revenue vs school expense
export const monthlyChart = [
  { month:"Jan", revenue:280000000, expense:215000000 },
  { month:"Feb", revenue:310000000, expense:238000000 },
  { month:"Mar", revenue:295000000, expense:290000000 },
  { month:"Apr", revenue:320000000, expense:205000000 },
  { month:"May", revenue:305000000, expense:187000000 },
  { month:"Jun", revenue:332500000, expense:180800000 },
];

// Expense by school unit
export const departmentChart = [
  { department:"Academic", amount:220000000 },
  { department:"Tuition",  amount:98000000 },
  { department:"Student",  amount:156000000 },
  { department:"Library",  amount:131800000 },
  { department:"Facilities", amount:338000000 },
  { department:"Primary", amount:172000000 },
];

// Over-budget records
export const overBudgetRows = [
  { id:"SCH-0042", dept:"Facilities Management",        cat:"Campus Maintenance", budget:45000000, actual:52300000, variance:16.2 },
  { id:"SCH-0117", dept:"Library and Learning Center",  cat:"Digital Library",     budget:20000000, actual:62000000, variance:210.0},
  { id:"SCH-0088", dept:"Academic Affairs Office",      cat:"Learning Equipment",  budget:32000000, actual:36800000, variance:15.0 },
  { id:"SCH-0203", dept:"Student Affairs Office",       cat:"Student Activities",  budget:8000000,  actual:9500000,  variance:18.75},
  { id:"SCH-0156", dept:"Primary School Office",        cat:"Classroom Supplies",  budget:15000000, actual:19200000, variance:28.0 },
];

// Alerts
export const alerts = [
  { id:1, level:"critical", message:"Library and Learning Center - Digital Library vượt ngân sách 210%", date:"2024-03-22" },
  { id:2, level:"warning",  message:"Facilities Management - Campus Maintenance tăng 2.4x so với tháng 2", date:"2024-03-15" },
  { id:3, level:"warning",  message:"Primary School Office - Classroom Supplies vượt ngân sách 28%", date:"2024-04-05" },
  { id:4, level:"info",     message:"Student Affairs Office - Student Activities tăng 1.9x so với tháng trước", date:"2024-05-10" },
];

// Upload preview
export const previewRows = [
  { txn:"SCH-0001", date:"2024-01-03", dept:"Tuition and Fees Office",      cat:"Tuition Revenue",    type:"revenue", budget:45000000, actual:41200000 },
  { txn:"SCH-0002", date:"2024-01-07", dept:"Academic Affairs Office",      cat:"Learning Equipment", type:"expense", budget:30000000, actual:28500000 },
  { txn:"SCH-0003", date:"2024-01-11", dept:"Library and Learning Center",  cat:"Library Resources",  type:"expense", budget:20000000, actual:22000000 },
  { txn:"SCH-0004", date:"2024-01-15", dept:"Student Affairs Office",       cat:"Scholarships",       type:"expense", budget:15000000, actual:14300000 },
  { txn:"SCH-0005", date:"2024-01-20", dept:"Primary School Office",        cat:"Meal Program",       type:"expense", budget:8000000,  actual:7800000  },
];

// AI suggested questions
export const suggestedQuestions = [
  "Đơn vị trường nào vượt ngân sách nhiều nhất trong Q1/2024?",
  "Tổng chi cho học bổng 6 tháng đầu năm là bao nhiêu?",
  "So sánh chi phí thiết bị học tập giữa các khoa/phòng.",
  "Tháng nào có tỷ lệ vượt ngân sách trường học cao nhất?",
  "Liệt kê các bản ghi thu chi cần rà soát trong tháng 3.",
];

// AI chat history
export const aiMessages = [
  {
    role:"user",
    text:"Đơn vị trường nào vượt ngân sách nhiều nhất trong Q1/2024?",
    time:"21:05",
  },
  {
    role:"assistant",
    text:`**Library and Learning Center** có mức vượt ngân sách cao nhất trong Q1/2024:\n\n- Khoản mục **Digital Library**: actual 62,000,000 / budget 20,000,000 -> vượt **210%**\n- Tổng chênh lệch Q1: **+42,000,000**\n\nXếp hạng tiếp theo: Primary School Office (+28%), Facilities Management (+16.2%).`,
    time:"21:05",
  },
];

// Users
export const usersList = [
  { id:1, name:"System Administrator", email:"admin@example.com",    role:"admin",           isActive:true,  createdAt:"2024-01-01" },
  { id:2, name:"Nguyễn Thị Lan",       email:"staff@example.com",    role:"finance_staff",   isActive:true,  createdAt:"2024-01-01" },
  { id:3, name:"Trần Văn Minh",        email:"manager@example.com",  role:"finance_manager", isActive:true,  createdAt:"2024-01-01" },
  { id:4, name:"Lê Thị Hoa",           email:"leader@example.com",   role:"leader",          isActive:true,  createdAt:"2024-01-01" },
  { id:5, name:"Phạm Văn Đức",         email:"staff2@example.com",   role:"finance_staff",   isActive:false, createdAt:"2024-02-15" },
];

export const ROLE_LABELS: Record<string, string> = {
  admin:           "Quản trị hệ thống trường",
  finance_staff:   "Nhân sự tài chính trường",
  finance_manager: "Quản lý ngân sách trường",
  leader:          "Ban giám hiệu / trưởng khoa",
};
