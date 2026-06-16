const GREETING_RESPONSE =
  "Xin chào! Tôi là SchoolFinance AI. Tôi chỉ hỗ trợ các câu hỏi về tài chính trường học như học phí, học bổng, khoản thu, khoản chi, ngân sách, báo cáo và cảnh báo tài chính.";

const OFF_TOPIC_RESPONSE =
  "Tôi chỉ hỗ trợ các câu hỏi về tài chính trường học. Vui lòng hỏi về học phí, học bổng, khoản thu, khoản chi, ngân sách, báo cáo, công nợ hoặc cảnh báo tài chính của trường.";

const GREETING_KEYWORDS = ["xin chao", "chao", "hello", "hi", "cam on", "thanks", "thank you"];

const SCHOOL_FINANCE_KEYWORDS = [
  "tai chinh",
  "ke toan",
  "ngan sach",
  "du toan",
  "quyet toan",
  "thu chi",
  "khoan thu",
  "khoan chi",
  "doanh thu",
  "chi phi",
  "tong chi",
  "tong thu",
  "hoc phi",
  "hoc bong",
  "cong no",
  "thu no",
  "mien giam",
  "tai tro",
  "quy",
  "hoa don",
  "phieu thu",
  "phieu chi",
  "bao cao",
  "can doi",
  "thua thieu",
  "chenh lech",
  "vuot ngan sach",
  "su dung ngan sach",
  "mua sam",
  "co so vat chat",
  "thiet bi",
  "hoc lieu",
  "luong",
  "phu cap",
  "kiem toan",
  "kiem tra noi bo",
  "phan tich",
  "so lieu",
  "giao dich",
  "transaction",
  "finance",
  "accounting",
  "budget",
  "revenue",
  "expense",
  "tuition",
  "scholarship",
  "invoice",
  "payment",
  "debt",
  "audit",
  "report",
];

const OFF_TOPIC_KEYWORDS = [
  "tong thong",
  "thoi tiet",
  "bong da",
  "the thao",
  "phim",
  "am nhac",
  "bai hat",
  "suc khoe",
  "y te",
  "lich su",
  "du lich",
  "nau an",
  "mon an",
  "lap trinh",
  "game",
  "giai tri",
  "tin tuc",
  "chinh tri",
];

const PERIOD_REQUEST_KEYWORDS = [
  "cho toi",
  "xem",
  "lay",
  "hien",
  "hien thi",
  "gui",
  "can",
  "muon",
  "liet ke",
  "tong hop",
  "thong ke",
  "phan tich",
  "bao cao",
  "kiem tra",
  "so sanh",
  "tinh",
];

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanAssistantText(text: string) {
  return (text || "")
    .split("\n")
    .filter((line) => {
      const normalizedLine = normalizeText(line.replace(/[*_]/g, ""));
      return !(normalizedLine.includes("ai tao ra") && normalizedLine.includes("su dung chinh thuc"));
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isGreetingMessage(text: string) {
  const normalized = normalizeText(text);
  return GREETING_KEYWORDS.some((keyword) => normalized === keyword || normalized.startsWith(`${keyword} `));
}

function hasPeriodReference(text: string) {
  const normalized = normalizeText(text);
  return (
    /\b(thang|quy|nam)\s*(\d{1,4}|i{1,3}|iv)?\b/.test(normalized) ||
    /\bq[1-4]\b/.test(normalized) ||
    /\b\d{1,2}\/\d{4}\b/.test(normalized) ||
    /\b\d{4}-\d{2}\b/.test(normalized)
  );
}

function looksLikePeriodFinanceRequest(text: string) {
  const normalized = normalizeText(text);
  if (OFF_TOPIC_KEYWORDS.some((keyword) => normalized.includes(keyword))) return false;
  if (!hasPeriodReference(text)) return false;

  const hasRequestWord = PERIOD_REQUEST_KEYWORDS.some((keyword) => normalized.includes(keyword));
  return hasRequestWord || normalized.split(" ").length <= 6;
}

export function isSchoolFinanceQuestion(text: string) {
  const normalized = normalizeText(text);
  if (SCHOOL_FINANCE_KEYWORDS.some((keyword) => normalized.includes(keyword))) return true;
  return looksLikePeriodFinanceRequest(text);
}

export function getLocalChatbotReply(text: string) {
  if (isGreetingMessage(text)) return GREETING_RESPONSE;
  if (!isSchoolFinanceQuestion(text)) return OFF_TOPIC_RESPONSE;
  return null;
}
