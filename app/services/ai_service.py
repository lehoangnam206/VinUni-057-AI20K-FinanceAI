import json
import os
import re
import unicodedata

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None


DEFAULT_AI_MODEL = "gpt-4o-mini"
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

GREETING_RESPONSE = (
    "Xin chào! Tôi là SchoolFinance AI. Tôi chỉ hỗ trợ các câu hỏi về tài chính trường học "
    "như học phí, học bổng, khoản thu, khoản chi, ngân sách, báo cáo và cảnh báo tài chính."
)
OFF_TOPIC_RESPONSE = (
    "Tôi chỉ hỗ trợ các câu hỏi về tài chính trường học. Vui lòng hỏi về học phí, học bổng, "
    "khoản thu, khoản chi, ngân sách, báo cáo, công nợ hoặc cảnh báo tài chính của trường."
)

GREETING_KEYWORDS = (
    "xin chao",
    "chao",
    "hello",
    "hi",
)

SCHOOL_FINANCE_KEYWORDS = (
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
)

OFF_TOPIC_KEYWORDS = (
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
)

PERIOD_REQUEST_KEYWORDS = (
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
)


def _normalize_text(text: str) -> str:
    normalized = unicodedata.normalize("NFKD", text.lower())
    no_accents = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    no_accents = no_accents.replace("đ", "d")
    return re.sub(r"\s+", " ", no_accents).strip()


def is_greeting_question(question: str) -> bool:
    q = _normalize_text(question)
    return q in GREETING_KEYWORDS or any(q.startswith(f"{keyword} ") for keyword in GREETING_KEYWORDS)


def is_school_finance_question(question: str) -> bool:
    q = _normalize_text(question)
    if any(keyword in q for keyword in SCHOOL_FINANCE_KEYWORDS):
        return True
    return looks_like_period_finance_request(question)


def has_period_reference(question: str) -> bool:
    q = _normalize_text(question)
    return bool(
        re.search(r"\b(thang|quy|nam)\s*(\d{1,4}|i{1,3}|iv)?\b", q)
        or re.search(r"\bq[1-4]\b", q)
        or re.search(r"\b\d{1,2}/\d{4}\b", q)
        or re.search(r"\b\d{4}-\d{2}\b", q)
    )


def looks_like_period_finance_request(question: str) -> bool:
    q = _normalize_text(question)
    if any(keyword in q for keyword in OFF_TOPIC_KEYWORDS):
        return False
    if not has_period_reference(question):
        return False

    words = q.split()
    has_request_word = any(keyword in q for keyword in PERIOD_REQUEST_KEYWORDS)
    return has_request_word or len(words) <= 6


def format_question_for_ai(question: str) -> str:
    if looks_like_period_finance_request(question):
        return (
            "Người dùng đang hỏi về kỳ báo cáo tài chính trường học. "
            f"Hãy tóm tắt, phân tích thu chi/ngân sách/cảnh báo tài chính cho yêu cầu: {question}"
        )
    return question


def clean_ai_answer(answer: str) -> str:
    cleaned_lines = []
    for line in (answer or "").splitlines():
        normalized_line = _normalize_text(line.strip("*_ "))
        is_old_chat_disclaimer = "ai tao ra" in normalized_line and "su dung chinh thuc" in normalized_line
        if not is_old_chat_disclaimer:
            cleaned_lines.append(line)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(cleaned_lines)).strip()


def get_ai_model() -> str:
    return os.getenv("OPENAI_MODEL") or os.getenv("AI_MODEL") or DEFAULT_AI_MODEL


def get_openai_client():
    try:
        from dotenv import load_dotenv

        load_dotenv(os.path.join(BASE_DIR, ".env"))
    except ImportError:
        pass

    if not OpenAI:
        return None

    api_key = os.getenv("OPENAI_API_KEY") or os.getenv("AI_API_KEY")
    base_url = os.getenv("OPENAI_BASE_URL") or os.getenv("AI_BASE_URL")
    if not api_key and not base_url:
        return None

    client_args = {"api_key": api_key or "not-needed"}
    if base_url:
        client_args["base_url"] = base_url.rstrip("/")

    return OpenAI(**client_args)


def _format_amount(value) -> str:
    try:
        return f"{float(value):,.0f}".replace(",", ".")
    except (TypeError, ValueError):
        return "0"


def _period_label(context_data: dict) -> str:
    period = context_data.get("period") or {}
    return period.get("label") or "dữ liệu hiện tại"


def _direct_finance_answer(question: str, context_data: dict) -> str | None:
    q = _normalize_text(question)
    label = _period_label(context_data)
    period = context_data.get("period") or {}

    if period and period.get("transaction_count") == 0:
        return f"Chưa có dữ liệu giao dịch trong {label}."

    if "hoc bong" in q:
        scholarship = context_data.get("scholarship_summary") or {}
        total_actual = scholarship.get("total_actual") or 0
        rows = scholarship.get("rows") or []
        if not rows or total_actual <= 0:
            return f"Chưa có bản ghi học bổng trong {label}."

        answer = (
            f"**Tổng giá trị học bổng trong {label}: {_format_amount(total_actual)}**\n\n"
            "| Đơn vị | Khoản mục | Số tiền |\n"
            "|---|---|---|\n"
        )
        for row in rows[:8]:
            answer += (
                f"| {row.get('department')} | {row.get('category')} | "
                f"{_format_amount(row.get('actual_amount'))} |\n"
            )
        return answer.strip()

    if "vuot ngan sach" in q:
        over_budget = context_data.get("over_budget") or []
        if not over_budget:
            return f"Không có khoản nào vượt ngân sách trong {label}."

        top = over_budget[0]
        answer = (
            f"**{top.get('department')}** là đơn vị vượt ngân sách cao nhất trong {label}.\n\n"
            f"- Khoản mục: **{top.get('category')}**\n"
            f"- Thực tế: **{_format_amount(top.get('actual_amount'))}**\n"
            f"- Ngân sách: **{_format_amount(top.get('budget_amount'))}**\n"
            f"- Tỷ lệ vượt: **{top.get('variance_percent')}%**"
        )
        if len(over_budget) > 1:
            answer += "\n\n**Các khoản vượt tiếp theo:**\n"
            for row in over_budget[1:4]:
                answer += (
                    f"- {row.get('department')} - {row.get('category')}: "
                    f"{row.get('variance_percent')}%\n"
                )
        return answer.strip()

    if has_period_reference(question):
        summary = context_data.get("summary") or {}
        if summary:
            return (
                f"**Tóm tắt tài chính trong {label}:**\n\n"
                f"- Tổng khoản thu: **{_format_amount(summary.get('total_revenue'))}**\n"
                f"- Tổng chi trường học: **{_format_amount(summary.get('total_expense'))}**\n"
                f"- Tổng ngân sách chi: **{_format_amount(summary.get('total_budget'))}**\n"
                f"- Tỷ lệ sử dụng ngân sách: **{summary.get('usage_percent')}%**"
            )

    return None


def ask_question(question: str, context_data: dict) -> str:
    """
    Trả lời câu hỏi dựa trên dữ liệu tài chính trường học cung cấp.
    """
    if is_greeting_question(question):
        return GREETING_RESPONSE
    if not is_school_finance_question(question):
        return OFF_TOPIC_RESPONSE

    direct_answer = _direct_finance_answer(question, context_data)
    if direct_answer:
        return direct_answer

    client = get_openai_client()

    system_prompt = (
        "Bạn là một trợ lý ảo chuyên phân tích dữ liệu tài chính trường học, đại học và tiểu học. "
        "Chỉ tập trung vào học phí, học bổng, khoản thu, khoản chi, ngân sách đơn vị trường, lớp, khoa/phòng và báo cáo cho ban giám hiệu. "
        "NGUYÊN TẮC BẮT BUỘC:\n"
        "1. KHÔNG được tự bịa số liệu. Mọi số liệu phải lấy từ dữ liệu được cung cấp.\n"
        "2. Chỉ trả lời câu hỏi thuộc phạm vi tài chính trường học. Nếu câu hỏi ngoài phạm vi, hãy trả lời đúng câu: "
        "'Tôi chỉ hỗ trợ các câu hỏi về tài chính trường học.'\n"
        "3. Các câu hỏi ngắn về tháng, quý, năm, ví dụ 'cho tôi quý tháng 4' hoặc 'xem tháng 4', phải hiểu là yêu cầu xem tài chính theo kỳ báo cáo.\n"
        "4. Nếu hỏi về tài chính nhưng không có dữ liệu phù hợp trong ngữ cảnh, hãy nói rõ là "
        "'Chưa có dữ liệu phù hợp để trả lời câu hỏi này'.\n"
        "5. Trả lời ngắn gọn, súc tích, đi thẳng vào trọng tâm.\n"
        "6. Cung cấp số liệu cụ thể nếu có trong dữ liệu."
    )

    effective_question = format_question_for_ai(question)
    user_prompt = f"Dữ liệu được cung cấp (JSON): {json.dumps(context_data, ensure_ascii=False)}\n\nCâu hỏi: {effective_question}"

    if client:
        try:
            response = client.chat.completions.create(
                model=get_ai_model(),
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.2,
            )
            return clean_ai_answer(response.choices[0].message.content or "Không thể tạo câu trả lời.")
        except Exception as e:
            print("OpenAI Error:", e)
            return _mock_ask_question(question, context_data, error=str(e))

    print("OpenAI client not initialized")
    return _mock_ask_question(question, context_data)


def _mock_ask_question(question: str, context_data: dict, error: str = None) -> str:
    """Mock trả lời nếu không có OpenAI API key."""
    q_lower = question.lower()

    if is_greeting_question(question):
        return GREETING_RESPONSE
    if not is_school_finance_question(question):
        return OFF_TOPIC_RESPONSE

    if not context_data or all(not v for v in context_data.values()):
        return "Chưa có dữ liệu phù hợp để trả lời câu hỏi này."

    direct_answer = _direct_finance_answer(question, context_data)
    if direct_answer:
        return direct_answer

    if has_period_reference(question):
        summary = context_data.get("summary", {})
        if summary:
            return (
                f"**Tóm tắt tài chính theo kỳ yêu cầu ({question}):**\n\n"
                f"- Tổng khoản thu: **{summary.get('total_revenue')}**\n"
                f"- Tổng chi trường học: **{summary.get('total_expense')}**\n"
                f"- Tổng ngân sách chi: **{summary.get('total_budget')}**\n"
                f"- Tỷ lệ sử dụng ngân sách: **{summary.get('usage_percent')}%**"
            )

    if "vượt ngân sách" in q_lower:
        over_budget = context_data.get("over_budget", [])
        if over_budget:
            top = over_budget[0]
            return (
                f"**{top.get('department')}** có mức vượt ngân sách cao nhất:\n"
                f"- {top.get('category')}: thực tế {top.get('actual_amount')} / "
                f"ngân sách {top.get('budget_amount')} -> **+{top.get('variance_percent')}%**"
            )
        return "Không có khoản nào vượt ngân sách dựa trên dữ liệu hiện tại."

    if "cao nhất" in q_lower or "tổng chi" in q_lower:
        expenses = context_data.get("expenses_detailed", [])
        if not expenses:
            return "Không có dữ liệu chi phí trường học."

        ans = "**Tổng chi trường học:**\n\n| Đơn vị trường | Chi phí |\n|---|---|\n"
        for exp in expenses:
            ans += f"| {exp.get('department')} | {exp.get('amount')} |\n"
        return ans.strip()

    if "tóm tắt" in q_lower:
        summary = context_data.get("summary", {})
        if summary:
            return (
                "**Tóm tắt tình hình tài chính trường học:**\n\n"
                f"- Tổng khoản thu: **{summary.get('total_revenue')}**\n"
                f"- Tổng chi trường học: **{summary.get('total_expense')}**\n"
                f"- Tỷ lệ sử dụng ngân sách: **{summary.get('usage_percent')}%**"
            )
        return "Không có dữ liệu tóm tắt."

    return (
        f"Dựa trên dữ liệu tài chính trường học hiện tại, tôi đang phân tích câu hỏi: **\"{question}\"**.\n"
        f"Dữ liệu có sẵn gồm: {', '.join(context_data.keys())}."
    )


def generate_report(period: str, report_type: str, context_data: dict) -> str:
    """
    Sinh báo cáo tài chính trường học nháp.
    """
    client = get_openai_client()

    system_prompt = (
        "Bạn là một chuyên gia phân tích tài chính trường học. Hãy tạo một báo cáo tài chính trường học nháp dựa trên dữ liệu được cung cấp.\n"
        "NGUYÊN TẮC BẮT BUỘC:\n"
        "1. KHÔNG tự bịa số liệu.\n"
        "2. Sử dụng định dạng Markdown cho báo cáo.\n"
        "3. Cấu trúc báo cáo bắt buộc phải gồm các phần: Tóm tắt tổng quan, Tình hình học phí và khoản thu, Tình hình chi trường học, Tình hình sử dụng ngân sách, Các khoản vượt ngân sách, Biến động bất thường, Điểm cần ban giám hiệu lưu ý.\n"
        "4. Ở cuối báo cáo, luôn thêm: '_Báo cáo do AI hỗ trợ, cần kiểm tra trước khi sử dụng chính thức._'"
    )

    user_prompt = f"Kỳ báo cáo: {period}\nLoại báo cáo: {report_type}\n\nDữ liệu được cung cấp (JSON): {json.dumps(context_data, ensure_ascii=False)}\n\nHãy tạo báo cáo tài chính trường học chi tiết."

    if client:
        try:
            response = client.chat.completions.create(
                model=get_ai_model(),
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.3,
            )
            return response.choices[0].message.content or "Không thể tạo báo cáo."
        except Exception as e:
            return _generate_report_from_context(period, report_type, context_data, error=str(e))
    return _generate_report_from_context(period, report_type, context_data)


def _generate_report_from_context(period: str, report_type: str, context_data: dict, error: str = None) -> str:
    """Render a report from the context data supplied by the caller."""
    summary = context_data.get("summary", {})
    over_budget = context_data.get("over_budget", [])

    content = (
        f"# Báo cáo tài chính trường học - {period}\n\n"
        f"**Loại báo cáo:** {report_type}\n\n"
        "## Tóm tắt tổng quan\n"
        f"- Tổng khoản thu: **{summary.get('total_revenue', 'N/A')}**\n"
        f"- Tổng chi trường học: **{summary.get('total_expense', 'N/A')}**\n"
        f"- Tỷ lệ sử dụng ngân sách: **{summary.get('usage_percent', 'N/A')}%**\n\n"
        "## Tình hình học phí và khoản thu\n"
        "Các khoản thu trong kỳ gồm học phí, tài trợ, dịch vụ học tập và các nguồn hỗ trợ khác.\n\n"
        "## Tình hình chi trường học\n"
        "Chi phí trong kỳ tập trung vào học bổng, học liệu, vận hành lớp học và cơ sở vật chất.\n\n"
        "## Tình hình sử dụng ngân sách\n"
        "Hầu hết các phòng ban đều trong hạn mức cho phép. Tuy nhiên có một số điểm cần lưu ý.\n\n"
        "## Các khoản vượt ngân sách\n"
    )

    if over_budget:
        for ob in over_budget:
            content += (
                f"- **{ob.get('department')} ({ob.get('category')})**: "
                f"Thực tế {ob.get('actual_amount')}, Ngân sách {ob.get('budget_amount')} "
                f"-> Vượt **{ob.get('variance_percent')}%**\n"
            )
    else:
        content += "Không ghi nhận khoản nào vượt ngân sách đáng kể.\n"

    content += (
        "\n## Biến động bất thường\n"
        "Chưa phát hiện biến động bất thường lớn dựa trên dữ liệu hiện tại.\n\n"
        "## Điểm cần ban giám hiệu lưu ý\n"
        "1. Theo dõi sát các khoản mục đang tiệm cận ngân sách được duyệt.\n"
        "2. Đánh giá lại ngân sách kỳ tiếp theo theo kế hoạch tuyển sinh, học bổng và nhu cầu lớp học.\n\n"
        "_Báo cáo do AI hỗ trợ, cần kiểm tra trước khi sử dụng chính thức._"
    )

    return content
