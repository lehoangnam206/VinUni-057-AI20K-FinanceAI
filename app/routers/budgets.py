"""app/routers/budgets.py - Budget management endpoints."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user, require_role
from app.models import Budget, FinancialTransaction, User
from app.permissions import BUDGET_MANAGE_ROLES, apply_department_scope
from app.schemas import (
    BudgetCreate,
    BudgetListResponse,
    BudgetResponse,
    BudgetSummaryResponse,
    BudgetUpdate,
    MessageResponse,
    PaginationMeta,
)

router = APIRouter(prefix="/budgets", tags=["Budgets"])


def _enum_value(value) -> str:
    return value.value if hasattr(value, "value") else str(value)


def _budget_key(budget: Budget) -> tuple[str, str, str]:
    return (budget.month, budget.department, budget.category)


def _base_query(
    db: Session,
    month: Optional[str],
    department: Optional[str],
    category: Optional[str],
    status_filter: Optional[str],
    current_user: User,
):
    q = db.query(Budget)
    if month:
        q = q.filter(Budget.month == month)
    q = apply_department_scope(q, Budget.department, current_user, department)
    if category:
        q = q.filter(Budget.category == category)
    if status_filter:
        q = q.filter(Budget.status == status_filter)
    return q


def _load_actuals(db: Session, budgets: list[Budget]) -> dict[tuple[str, str, str], float]:
    keys = {_budget_key(b) for b in budgets}
    if not keys:
        return {}

    conditions = [
        and_(
            FinancialTransaction.month == month,
            FinancialTransaction.department == department,
            FinancialTransaction.category == category,
        )
        for month, department, category in keys
    ]

    rows = (
        db.query(
            FinancialTransaction.month,
            FinancialTransaction.department,
            FinancialTransaction.category,
            func.sum(FinancialTransaction.actual_amount).label("actual"),
        )
        .filter(
            FinancialTransaction.transaction_type == "expense",
            or_(*conditions),
        )
        .group_by(
            FinancialTransaction.month,
            FinancialTransaction.department,
            FinancialTransaction.category,
        )
        .all()
    )

    return {
        (r.month, r.department, r.category): round(float(r.actual or 0), 2)
        for r in rows
    }


def _to_response(budget: Budget, actuals: dict[tuple[str, str, str], float]) -> BudgetResponse:
    actual = actuals.get(_budget_key(budget), 0.0)
    allocated = float(budget.allocated_amount or 0)
    remaining = round(allocated - actual, 2)
    utilization = round((actual / allocated * 100) if allocated else 0, 2)

    return BudgetResponse(
        id=budget.id,
        month=budget.month,
        department=budget.department,
        category=budget.category,
        allocated_amount=round(allocated, 2),
        actual_amount=actual,
        remaining_amount=remaining,
        utilization_percent=utilization,
        status=_enum_value(budget.status),
        notes=budget.notes,
        created_by=budget.created_by,
        created_at=budget.created_at,
        updated_at=budget.updated_at,
    )


def _find_duplicate(
    db: Session,
    month: str,
    department: str,
    category: str,
    exclude_id: Optional[int] = None,
) -> Optional[Budget]:
    q = db.query(Budget).filter(
        Budget.month == month,
        Budget.department == department,
        Budget.category == category,
    )
    if exclude_id is not None:
        q = q.filter(Budget.id != exclude_id)
    return q.first()


@router.get("", response_model=BudgetListResponse, summary="List budgets")
def list_budgets(
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    department: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(
        default=None,
        alias="status",
        pattern="^(active|locked|archived)$",
    ),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = _base_query(db, month, department, category, status_filter, current_user)
    total = q.count()
    rows = (
        q.order_by(Budget.month.desc(), Budget.department.asc(), Budget.category.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    actuals = _load_actuals(db, rows)

    return BudgetListResponse(
        data=[_to_response(b, actuals) for b in rows],
        meta=PaginationMeta(total=total, page=page, limit=limit),
    )


@router.get("/summary", response_model=BudgetSummaryResponse, summary="Budget utilization summary")
def get_budget_summary(
    month: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    department: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(
        default=None,
        alias="status",
        pattern="^(active|locked|archived)$",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    budgets = _base_query(db, month, department, category, status_filter, current_user).all()
    actuals = _load_actuals(db, budgets)

    total_allocated = round(sum(float(b.allocated_amount or 0) for b in budgets), 2)
    total_actual = round(sum(actuals.get(_budget_key(b), 0.0) for b in budgets), 2)
    total_remaining = round(total_allocated - total_actual, 2)
    utilization = round((total_actual / total_allocated * 100) if total_allocated else 0, 2)
    over_budget_count = sum(
        1 for b in budgets
        if actuals.get(_budget_key(b), 0.0) > float(b.allocated_amount or 0)
    )

    return BudgetSummaryResponse(
        total_allocated=total_allocated,
        total_actual=total_actual,
        total_remaining=total_remaining,
        utilization_percent=utilization,
        over_budget_count=over_budget_count,
        active_budget_count=sum(1 for b in budgets if _enum_value(b.status) == "active"),
        archived_budget_count=sum(1 for b in budgets if _enum_value(b.status) == "archived"),
    )


@router.post("", response_model=BudgetResponse, status_code=status.HTTP_201_CREATED,
             summary="Create a budget")
def create_budget(
    body: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(*BUDGET_MANAGE_ROLES)),
):
    if _find_duplicate(db, body.month, body.department, body.category):
        raise HTTPException(
            status_code=409,
            detail="Budget already exists for this month, department, and category",
        )

    budget = Budget(
        month=body.month,
        department=body.department,
        category=body.category,
        allocated_amount=body.allocated_amount,
        status=body.status,
        notes=body.notes,
        created_by=current_user.id,
    )
    db.add(budget)
    db.commit()
    db.refresh(budget)
    return _to_response(budget, _load_actuals(db, [budget]))


@router.put("/{budget_id}", response_model=BudgetResponse, summary="Update a budget")
def update_budget(
    budget_id: int,
    body: BudgetUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_role(*BUDGET_MANAGE_ROLES)),
):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    updates = body.model_dump(exclude_unset=True)
    next_month = updates.get("month", budget.month)
    next_department = updates.get("department", budget.department)
    next_category = updates.get("category", budget.category)
    if _find_duplicate(db, next_month, next_department, next_category, exclude_id=budget.id):
        raise HTTPException(
            status_code=409,
            detail="Budget already exists for this month, department, and category",
        )

    for field, value in updates.items():
        setattr(budget, field, value)
    budget.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(budget)
    return _to_response(budget, _load_actuals(db, [budget]))


@router.delete("/{budget_id}", response_model=MessageResponse, summary="Delete a budget")
def delete_budget(
    budget_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_role(*BUDGET_MANAGE_ROLES)),
):
    budget = db.get(Budget, budget_id)
    if not budget:
        raise HTTPException(status_code=404, detail="Budget not found")

    db.delete(budget)
    db.commit()
    return MessageResponse(message=f"Budget {budget_id} deleted")
