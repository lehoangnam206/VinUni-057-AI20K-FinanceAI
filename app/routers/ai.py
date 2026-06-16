"""app/routers/ai.py – AI assistant and report generation endpoints"""

import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database     import get_db
from app.models       import User, AIQuery, Report, ReportType, ReportStatus, FinancialTransaction
from app.schemas      import (AIAskRequest, AIAskResponse,
                               AIGenerateReportRequest, AIHistoryMessage,
                               AIHistoryResponse, ReportResponse)
from app.dependencies import get_current_user, require_role
from app.permissions import REPORT_CREATE_ROLES, apply_department_scope

router = APIRouter(prefix="/ai", tags=["AI"])

# ── Simple rule-based mock AI engine ─────────────────────────────────────────
KEYWORDS = {
    "vượt ngân sách": (
        "Dựa trên dữ liệu 6 tháng đầu năm 2024:\n\n"
        "**Library and Learning Center** có mức vượt ngân sách cao nhất:\n"
        "- Digital Library: actual 62,000,000 / budget 20,000,000 -> **+210%**\n\n"
        "Xếp hạng tiếp theo:\n"
        "1. Primary School Office - Classroom Supplies: **+28%**\n"
        "2. Facilities Management - Campus Maintenance: **+16.2%**\n"
        "3. Academic Affairs Office - Learning Equipment: **+15%**"
    ),
    "học bổng": (
        "**Tổng chi học bổng** 6 tháng đầu năm 2024:\n\n"
        "| Đơn vị trường | Chi phí |\n|---|---|\n"
        "| Student Affairs Office | 52,300,000 |\n"
        "| Academic Affairs Office | 44,200,000 |\n"
        "| Primary School Office | 38,500,000 |\n"
        "| Admissions Office | 32,100,000 |\n\n"
        "**Tổng cộng: 167,100,000** (ngân sách: 170,000,000 -> còn 1.7%)"
    ),
    "tháng": (
        "**Phân tích theo tháng:**\n\n"
        "Tháng 3/2024 có tỷ lệ vượt ngân sách cao nhất với 12/72 bản ghi thu chi (16.7%).\n"
        "Chi phí cần rà soát chủ yếu tại Library and Learning Center và Facilities Management."
    ),
}

def mock_ai_answer(question: str) -> str:
    q_lower = question.lower()
    for kw, ans in KEYWORDS.items():
        if kw in q_lower:
            return ans
    return (
        f"Dựa trên dữ liệu tài chính trường học hiện tại, câu hỏi **\"{question}\"** "
        "đang được phân tích.\n\n"
        "Tổng quan 6 tháng đầu 2024:\n"
        "- Tổng khoản thu: **1,842,500,000**\n"
        "- Tổng chi trường học: **1,315,800,000**\n"
        "- Tỷ lệ sử dụng ngân sách: **89.07%**\n"
        "- Số bản ghi vượt ngân sách: **63**\n\n"
        "_Để phân tích chi tiết hơn, vui lòng liên kết với AI model thực tế._"
    )
# ─────────────────────────────────────────────────────────────────────────────


from app.services.ai_service import (
    GREETING_RESPONSE,
    OFF_TOPIC_RESPONSE,
    ask_question,
    is_greeting_question,
    is_school_finance_question,
)
from sqlalchemy import case, func, or_


def _normalize_question(text: str) -> str:
    import unicodedata

    normalized = unicodedata.normalize("NFKD", text.lower())
    no_accents = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    no_accents = no_accents.replace("đ", "d")
    return re.sub(r"\s+", " ", no_accents).strip()


def _latest_year(db: Session, month_number: int | None = None) -> int:
    query = db.query(func.max(FinancialTransaction.month))
    if month_number:
        query = query.filter(FinancialTransaction.month.like(f"%-{month_number:02d}"))
    latest_month = query.scalar()
    if latest_month and len(latest_month) >= 4:
        return int(latest_month[:4])
    return datetime.now(timezone.utc).year


def _period_from_question(question: str, db: Session) -> dict | None:
    q = _normalize_question(question)
    year_match = re.search(r"\b(19\d{2}|20\d{2})\b", q)
    year = int(year_match.group(1)) if year_match else None
    first_six = bool(re.search(r"\b(6|sau)\s*thang\s*dau\b", q) or "dau nam" in q)

    quarter_number = None
    quarter_match = re.search(r"\bq\s*([1-4])\b", q) or re.search(r"\bquy\s*([1-4]|i{1,3}|iv)\b", q)
    if quarter_match:
        raw_quarter = quarter_match.group(1)
        quarter_number = {"i": 1, "ii": 2, "iii": 3, "iv": 4}.get(raw_quarter)
        if quarter_number is None:
            quarter_number = int(raw_quarter)

    month_number = None
    month_match = re.search(r"\bthang\s*(0?[1-9]|1[0-2])\b", q)
    if month_match:
        month_number = int(month_match.group(1))

    compact_month_match = re.search(r"\b(19\d{2}|20\d{2})-(0[1-9]|1[0-2])\b", q)
    slash_month_match = re.search(r"\b(0?[1-9]|1[0-2])/(19\d{2}|20\d{2})\b", q)
    if compact_month_match:
        year = int(compact_month_match.group(1))
        month_number = int(compact_month_match.group(2))
    elif slash_month_match:
        month_number = int(slash_month_match.group(1))
        year = int(slash_month_match.group(2))

    if not (first_six or quarter_number or month_number):
        return None

    if year is None:
        year = _latest_year(db, month_number)

    if first_six:
        month_numbers = range(1, 7)
        label = f"6 tháng đầu năm {year}"
        kind = "first_six"
    elif quarter_number:
        start_month = (quarter_number - 1) * 3 + 1
        month_numbers = range(start_month, start_month + 3)
        label = f"Q{quarter_number}/{year}"
        kind = "quarter"
    else:
        month_numbers = [month_number]
        label = f"tháng {month_number:02d}/{year}"
        kind = "month"

    return {
        "label": label,
        "months": [f"{year}-{month:02d}" for month in month_numbers],
        "month_numbers": list(month_numbers),
        "kind": kind,
        "year_explicit": year_match is not None or compact_month_match is not None or slash_month_match is not None,
    }


def _apply_period(query, period: dict | None):
    if not period:
        return query
    return query.filter(FinancialTransaction.month.in_(period["months"]))


def _scholarship_filter():
    return or_(
        FinancialTransaction.category.ilike("%Scholar%"),
        FinancialTransaction.category.ilike("%học bổng%"),
        FinancialTransaction.category.ilike("%hoc bong%"),
        FinancialTransaction.description.ilike("%Scholar%"),
        FinancialTransaction.description.ilike("%học bổng%"),
        FinancialTransaction.description.ilike("%hoc bong%"),
    )


def _latest_period_with_scholarship(db: Session, current_user: User, period: dict | None) -> dict | None:
    if not period or period.get("year_explicit"):
        return period

    month_numbers = period.get("month_numbers") or []
    if not month_numbers:
        return period

    month_filter = or_(*[FinancialTransaction.month.like(f"%-{month:02d}") for month in month_numbers])
    year_expr = func.substring(FinancialTransaction.month, 1, 4)
    query = db.query(
        year_expr.label("year"),
        func.sum(FinancialTransaction.actual_amount).label("total_actual"),
    )
    query = apply_department_scope(query, FinancialTransaction.department, current_user)
    row = query.filter(
        month_filter,
        _scholarship_filter(),
    ).group_by(year_expr).having(
        func.sum(FinancialTransaction.actual_amount) > 0
    ).order_by(
        year_expr.desc()
    ).first()

    if not row:
        return period

    year = int(row.year)
    months = [f"{year}-{month:02d}" for month in month_numbers]
    if period.get("kind") == "first_six":
        label = f"6 tháng đầu năm {year}"
    elif period.get("kind") == "quarter":
        quarter = ((month_numbers[0] - 1) // 3) + 1
        label = f"Q{quarter}/{year}"
    else:
        label = f"tháng {month_numbers[0]:02d}/{year}"

    return {
        **period,
        "label": label,
        "months": months,
        "year_explicit": False,
        "year_inferred_from_scholarship": True,
    }

@router.get("/history", response_model=AIHistoryResponse,
            summary="List current user's AI chat history")
def list_ai_history(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(AIQuery)
        .filter(AIQuery.user_id == current_user.id)
        .order_by(AIQuery.created_at.desc())
        .limit(limit)
        .all()
    )

    messages: list[AIHistoryMessage] = []
    for row in reversed(rows):
        messages.append(
            AIHistoryMessage(
                id=f"{row.id}-user",
                role="user",
                text=row.question,
                created_at=row.created_at,
            )
        )
        if row.answer:
            messages.append(
                AIHistoryMessage(
                    id=f"{row.id}-assistant",
                    role="assistant",
                    text=row.answer,
                    created_at=row.created_at,
                )
            )

    return AIHistoryResponse(data=messages)

@router.post("/ask", response_model=AIAskResponse,
             summary="Ask AI a question about school finance data")
def ask_ai(
    body:         AIAskRequest,
    db:           Session = Depends(get_db),
    current_user: User    = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    if is_greeting_question(body.question):
        return AIAskResponse(
            question=body.question,
            answer=GREETING_RESPONSE,
            data_source=body.data_source or "financial_transactions",
            created_at=now,
        )

    if not is_school_finance_question(body.question):
        return AIAskResponse(
            question=body.question,
            answer=OFF_TOPIC_RESPONSE,
            data_source=body.data_source or "financial_transactions",
            created_at=now,
        )

    # Lấy dữ liệu context từ DB
    period = _period_from_question(body.question, db)
    if "hoc bong" in _normalize_question(body.question):
        period = _latest_period_with_scholarship(db, current_user, period)
    context_data = {}
    
    from app.models import TransactionType
    
    base_query = apply_department_scope(
        db.query(FinancialTransaction),
        FinancialTransaction.department,
        current_user,
    )
    base_query = _apply_period(base_query, period)

    if period:
        context_data["period"] = {
            "label": period["label"],
            "months": period["months"],
            "transaction_count": base_query.count(),
        }
    
    # 1. Lấy dữ liệu over budget
    over_budget_query = base_query
    over_budget_txns = over_budget_query.filter(
        FinancialTransaction.variance_percent > 0
    ).order_by(FinancialTransaction.variance_percent.desc()).limit(10).all()
    
    context_data["over_budget"] = [
        {
            "department": txn.department,
            "category": txn.category,
            "actual_amount": txn.actual_amount,
            "budget_amount": txn.budget_amount,
            "variance_percent": txn.variance_percent
        } for txn in over_budget_txns
    ]
    
    # 2. Lấy dữ liệu chi tiết chi phí
    expenses_query = db.query(
        FinancialTransaction.department,
        FinancialTransaction.category,
        func.sum(FinancialTransaction.actual_amount).label("total_amount")
    )
    expenses_query = apply_department_scope(expenses_query, FinancialTransaction.department, current_user)
    expenses_query = _apply_period(expenses_query, period)
    expenses_detailed = expenses_query.filter(
        FinancialTransaction.transaction_type == TransactionType.expense
    ).group_by(FinancialTransaction.department, FinancialTransaction.category).all()
    
    context_data["expenses_detailed"] = [
        {"department": e.department, "category": e.category, "amount": e.total_amount} for e in expenses_detailed
    ]
    
    # 3. Lấy dữ liệu chi tiết doanh thu
    revenues_query = db.query(
        FinancialTransaction.department,
        FinancialTransaction.category,
        func.sum(FinancialTransaction.actual_amount).label("total_amount")
    )
    revenues_query = apply_department_scope(revenues_query, FinancialTransaction.department, current_user)
    revenues_query = _apply_period(revenues_query, period)
    revenues_detailed = revenues_query.filter(
        FinancialTransaction.transaction_type == TransactionType.revenue
    ).group_by(FinancialTransaction.department, FinancialTransaction.category).all()
    
    context_data["revenues_detailed"] = [
        {"department": e.department, "category": e.category, "amount": e.total_amount} for e in revenues_detailed
    ]
    
    # 4. Lấy dữ liệu tóm tắt tổng quan
    summary_query = base_query
    total_expense = summary_query.with_entities(func.sum(FinancialTransaction.actual_amount)).filter(FinancialTransaction.transaction_type == TransactionType.expense).scalar() or 0
    total_revenue = summary_query.with_entities(func.sum(FinancialTransaction.actual_amount)).filter(FinancialTransaction.transaction_type == TransactionType.revenue).scalar() or 0
    total_budget = summary_query.with_entities(func.sum(FinancialTransaction.budget_amount)).filter(FinancialTransaction.transaction_type == TransactionType.expense).scalar() or 1
    
    context_data["summary"] = {
        "total_revenue": total_revenue,
        "total_expense": total_expense,
        "total_budget": total_budget,
        "usage_percent": round((total_expense / total_budget) * 100, 2) if total_budget > 0 else 0
    }

    scholarship_query = base_query.filter(_scholarship_filter())
    scholarship_rows = scholarship_query.with_entities(
        FinancialTransaction.department,
        FinancialTransaction.category,
        func.sum(FinancialTransaction.actual_amount).label("total_actual"),
        func.sum(FinancialTransaction.budget_amount).label("total_budget"),
        func.count(FinancialTransaction.id).label("record_count"),
    ).group_by(
        FinancialTransaction.department,
        FinancialTransaction.category,
    ).order_by(
        func.sum(FinancialTransaction.actual_amount).desc()
    ).limit(20).all()

    context_data["scholarship_summary"] = {
        "total_actual": scholarship_query.with_entities(func.sum(FinancialTransaction.actual_amount)).scalar() or 0,
        "total_budget": scholarship_query.with_entities(func.sum(FinancialTransaction.budget_amount)).scalar() or 0,
        "record_count": scholarship_query.count(),
        "rows": [
            {
                "department": row.department,
                "category": row.category,
                "actual_amount": row.total_actual,
                "budget_amount": row.total_budget,
                "record_count": row.record_count,
            }
            for row in scholarship_rows
        ],
    }

    answer = ask_question(body.question, context_data)

    # Persist to ai_queries table
    record = AIQuery(
        user_id     = current_user.id,
        question    = body.question,
        answer      = answer,
        data_source = body.data_source or "financial_transactions",
        created_at  = datetime.now(timezone.utc),
    )
    db.add(record); db.commit()

    return AIAskResponse(
        question    = body.question,
        answer      = answer,
        data_source = body.data_source or "financial_transactions",
        created_at  = record.created_at,
    )


def _format_amount(value) -> str:
    try:
        return f"{float(value or 0):,.0f}".replace(",", ".")
    except (TypeError, ValueError):
        return "0"


def _format_percent(value) -> str:
    try:
        return f"{float(value or 0):.2f}".rstrip("0").rstrip(".")
    except (TypeError, ValueError):
        return "0"


def _report_months(period: str, report_type: str) -> tuple[list[str], str]:
    normalized = (period or "").strip()
    month_match = re.fullmatch(r"(20\d{2}|19\d{2})-(0[1-9]|1[0-2])", normalized)
    quarter_match = re.fullmatch(r"(20\d{2}|19\d{2})-Q([1-4])", normalized, re.IGNORECASE)
    year_match = re.fullmatch(r"(20\d{2}|19\d{2})", normalized)

    if report_type == ReportType.monthly.value:
        if not month_match:
            raise HTTPException(status_code=422, detail="Kỳ báo cáo tháng phải có dạng YYYY-MM")
        year, month = month_match.groups()
        return [normalized], f"tháng {month}/{year}"

    if report_type == ReportType.quarterly.value:
        if not quarter_match:
            raise HTTPException(status_code=422, detail="Kỳ báo cáo quý phải có dạng YYYY-Q1..YYYY-Q4")
        year, quarter_text = quarter_match.groups()
        quarter = int(quarter_text)
        start_month = (quarter - 1) * 3 + 1
        months = [f"{year}-{month:02d}" for month in range(start_month, start_month + 3)]
        return months, f"quý {quarter}/{year}"

    if report_type == ReportType.annual.value:
        if not year_match:
            raise HTTPException(status_code=422, detail="Kỳ báo cáo năm phải có dạng YYYY")
        year = year_match.group(1)
        return [f"{year}-{month:02d}" for month in range(1, 13)], f"năm {year}"

    if report_type == ReportType.custom.value:
        custom_months = [p.strip() for p in normalized.split(",") if p.strip()]
        if custom_months and all(re.fullmatch(r"(20\d{2}|19\d{2})-(0[1-9]|1[0-2])", p) for p in custom_months):
            return custom_months, ", ".join(custom_months)
        if month_match:
            year, month = month_match.groups()
            return [normalized], f"tháng {month}/{year}"
        if quarter_match:
            year, quarter_text = quarter_match.groups()
            quarter = int(quarter_text)
            start_month = (quarter - 1) * 3 + 1
            months = [f"{year}-{month:02d}" for month in range(start_month, start_month + 3)]
            return months, f"quý {quarter}/{year}"
        if year_match:
            year = year_match.group(1)
            return [f"{year}-{month:02d}" for month in range(1, 13)], f"năm {year}"

    raise HTTPException(status_code=422, detail="Kỳ báo cáo không hợp lệ")


def _report_type_label(report_type: str) -> str:
    labels = {
        ReportType.monthly.value: "Báo cáo tháng",
        ReportType.quarterly.value: "Báo cáo quý",
        ReportType.annual.value: "Báo cáo năm",
        ReportType.custom.value: "Báo cáo tùy chỉnh",
    }
    return labels.get(report_type, report_type)


def _build_report_content(
    *,
    period_label: str,
    report_type: str,
    months: list[str],
    transaction_count: int,
    total_revenue: float,
    total_expense: float,
    total_budget: float,
    department_rows,
    revenue_rows,
    expense_rows,
    over_budget_rows,
    departments: list[str] | None,
) -> str:
    budget_remaining = total_budget - total_expense
    usage_percent = (total_expense / total_budget * 100) if total_budget else 0
    scope_label = ", ".join(departments) if departments else "Tất cả phòng ban được phân quyền"

    content = (
        f"# Báo cáo tài chính trường học - {period_label}\n\n"
        f"**Loại báo cáo:** {_report_type_label(report_type)}\n"
        f"**Kỳ dữ liệu:** {', '.join(months)}\n"
        f"**Phạm vi phòng ban:** {scope_label}\n"
        f"**Nguồn số liệu:** {transaction_count} giao dịch thật trong hệ thống\n\n"
        "## Tóm tắt tổng quan\n"
        f"- Tổng khoản thu: **{_format_amount(total_revenue)}**\n"
        f"- Tổng chi trường học: **{_format_amount(total_expense)}**\n"
        f"- Tổng ngân sách chi: **{_format_amount(total_budget)}**\n"
        f"- Ngân sách còn lại: **{_format_amount(budget_remaining)}**\n"
        f"- Tỷ lệ sử dụng ngân sách: **{_format_percent(usage_percent)}%**\n"
        f"- Số khoản chi vượt ngân sách: **{len(over_budget_rows)}**\n\n"
        "## Khoản thu theo danh mục\n"
    )

    if revenue_rows:
        for row in revenue_rows:
            content += f"- {row.category}: **{_format_amount(row.total_amount)}**\n"
    else:
        content += "- Chưa ghi nhận khoản thu trong kỳ dữ liệu này.\n"

    content += "\n## Chi phí theo danh mục\n"
    if expense_rows:
        for row in expense_rows:
            content += f"- {row.category}: **{_format_amount(row.total_amount)}**\n"
    else:
        content += "- Chưa ghi nhận khoản chi trong kỳ dữ liệu này.\n"

    content += "\n## Sử dụng ngân sách theo phòng ban\n"
    if department_rows:
        content += "| Phòng ban | Khoản thu | Chi phí | Ngân sách chi | Sử dụng |\n|---|---:|---:|---:|---:|\n"
        for row in department_rows:
            dept_expense = float(row.total_expense or 0)
            dept_budget = float(row.total_budget or 0)
            dept_usage = (dept_expense / dept_budget * 100) if dept_budget else 0
            content += (
                f"| {row.department} | {_format_amount(row.total_revenue)} | "
                f"{_format_amount(dept_expense)} | {_format_amount(dept_budget)} | "
                f"{_format_percent(dept_usage)}% |\n"
            )
    else:
        content += "Chưa có dữ liệu theo phòng ban trong kỳ này.\n"

    content += "\n## Các khoản vượt ngân sách\n"
    if over_budget_rows:
        for txn in over_budget_rows:
            variance_amount = float(txn.actual_amount or 0) - float(txn.budget_amount or 0)
            variance_percent = txn.variance_percent
            if variance_percent is None and txn.budget_amount:
                variance_percent = variance_amount / float(txn.budget_amount) * 100
            content += (
                f"- **{txn.department} - {txn.category}** ({txn.transaction_id}): "
                f"thực tế **{_format_amount(txn.actual_amount)}**, "
                f"ngân sách **{_format_amount(txn.budget_amount)}**, "
                f"vượt **{_format_amount(variance_amount)}** "
                f"({_format_percent(variance_percent)}%).\n"
            )
    else:
        content += "Không có khoản chi vượt ngân sách trong kỳ dữ liệu này.\n"

    content += "\n## Điểm cần ban giám hiệu lưu ý\n"
    if over_budget_rows:
        top = over_budget_rows[0]
        content += (
            f"- Ưu tiên rà soát khoản vượt ngân sách lớn nhất: "
            f"**{top.department} - {top.category}** ({top.transaction_id}).\n"
        )
    if total_budget and total_expense > total_budget:
        content += "- Tổng chi đã vượt ngân sách kỳ này, cần rà soát kế hoạch phân bổ hoặc phê duyệt bổ sung.\n"
    elif total_budget:
        content += "- Tổng chi vẫn nằm trong ngân sách kỳ này theo dữ liệu hiện có.\n"
    else:
        content += "- Chưa có ngân sách chi để đối chiếu trong kỳ này.\n"

    return content


@router.post("/generate-report", response_model=ReportResponse,
             summary="Generate a draft school finance report from real transactions")
def generate_report(
    body:         AIGenerateReportRequest,
    db:           Session = Depends(get_db),
    current_user: User    = Depends(require_role(*REPORT_CREATE_ROLES)),
):
    from app.models import TransactionType

    months, period_label = _report_months(body.period, body.report_type)
    departments = [d for d in (body.departments or []) if d]

    base_query = db.query(FinancialTransaction).filter(FinancialTransaction.month.in_(months))
    base_query = apply_department_scope(base_query, FinancialTransaction.department, current_user)
    if departments:
        base_query = base_query.filter(FinancialTransaction.department.in_(departments))

    transaction_count = base_query.count()
    if transaction_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Không có dữ liệu giao dịch thật cho kỳ báo cáo đã chọn",
        )

    agg = base_query.with_entities(
        func.sum(case((FinancialTransaction.transaction_type == TransactionType.revenue, FinancialTransaction.actual_amount), else_=0)).label("total_revenue"),
        func.sum(case((FinancialTransaction.transaction_type == TransactionType.expense, FinancialTransaction.actual_amount), else_=0)).label("total_expense"),
        func.sum(case((FinancialTransaction.transaction_type == TransactionType.expense, FinancialTransaction.budget_amount), else_=0)).label("total_budget"),
    ).one()

    revenue_amount = case((FinancialTransaction.transaction_type == TransactionType.revenue, FinancialTransaction.actual_amount), else_=0)
    expense_amount = case((FinancialTransaction.transaction_type == TransactionType.expense, FinancialTransaction.actual_amount), else_=0)
    budget_amount = case((FinancialTransaction.transaction_type == TransactionType.expense, FinancialTransaction.budget_amount), else_=0)

    department_rows = (
        base_query.with_entities(
            FinancialTransaction.department,
            func.sum(revenue_amount).label("total_revenue"),
            func.sum(expense_amount).label("total_expense"),
            func.sum(budget_amount).label("total_budget"),
        )
        .group_by(FinancialTransaction.department)
        .order_by(func.sum(expense_amount).desc())
        .all()
    )

    revenue_rows = (
        base_query.filter(FinancialTransaction.transaction_type == TransactionType.revenue)
        .with_entities(
            FinancialTransaction.category,
            func.sum(FinancialTransaction.actual_amount).label("total_amount"),
        )
        .group_by(FinancialTransaction.category)
        .order_by(func.sum(FinancialTransaction.actual_amount).desc())
        .limit(10)
        .all()
    )

    expense_rows = (
        base_query.filter(FinancialTransaction.transaction_type == TransactionType.expense)
        .with_entities(
            FinancialTransaction.category,
            func.sum(FinancialTransaction.actual_amount).label("total_amount"),
        )
        .group_by(FinancialTransaction.category)
        .order_by(func.sum(FinancialTransaction.actual_amount).desc())
        .limit(10)
        .all()
    )

    over_budget_rows = (
        base_query.filter(
            FinancialTransaction.transaction_type == TransactionType.expense,
            FinancialTransaction.actual_amount > FinancialTransaction.budget_amount,
        )
        .order_by(FinancialTransaction.variance_percent.desc(), FinancialTransaction.variance_amount.desc())
        .limit(10)
        .all()
    )

    content = _build_report_content(
        period_label=period_label,
        report_type=body.report_type,
        months=months,
        transaction_count=transaction_count,
        total_revenue=float(agg.total_revenue or 0),
        total_expense=float(agg.total_expense or 0),
        total_budget=float(agg.total_budget or 0),
        department_rows=department_rows,
        revenue_rows=revenue_rows,
        expense_rows=expense_rows,
        over_budget_rows=over_budget_rows,
        departments=departments or None,
    )

    report = Report(
        report_title  = f"Báo cáo tài chính trường học {period_label}",
        report_period = body.period,
        report_type   = ReportType(body.report_type),
        content       = content,
        status        = ReportStatus.draft,
        created_by    = current_user.id,
        created_at    = datetime.now(timezone.utc),
    )
    db.add(report); db.commit(); db.refresh(report)
    return ReportResponse.model_validate(report)

