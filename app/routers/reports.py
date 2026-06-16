"""app/routers/reports.py – Report CRUD and approval workflow"""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database     import get_db
from app.models       import User, Report, ReportStatus, FinancialTransaction
from app.schemas      import (ReportResponse, ReportListResponse,
                               PaginationMeta, ReportActionRequest, MessageResponse)
from app.dependencies import get_current_user, require_role
from app.permissions  import REPORT_APPROVE_ROLES, REPORT_REVIEW_ROLES, apply_department_scope

router = APIRouter(prefix="/reports", tags=["Reports"])


class ReportPeriodsResponse(BaseModel):
    monthly: list[str]
    quarterly: list[str]
    annual: list[str]


def _status_value(status) -> str:
    return status.value if hasattr(status, "value") else str(status)


def _quarters_from_months(months: list[str]) -> list[str]:
    quarters = set()
    for month in months:
        if not month or len(month) < 7:
            continue
        try:
            year = month[:4]
            month_number = int(month[5:7])
        except ValueError:
            continue
        quarter = ((month_number - 1) // 3) + 1
        quarters.add(f"{year}-Q{quarter}")
    return sorted(quarters, reverse=True)


@router.get("", response_model=ReportListResponse, summary="List all reports")
def list_reports(
    status: Optional[str] = Query(default=None, pattern="^(draft|reviewed|approved)$"),
    period: Optional[str] = Query(default=None, example="2024-03"),
    page:   int           = Query(default=1,  ge=1),
    limit:  int           = Query(default=20, ge=1, le=100),
    db:     Session = Depends(get_db),
    _:      User    = Depends(get_current_user),
):
    q = db.query(Report).filter(~Report.report_title.ilike("%(AI Draft)%"))
    if status: q = q.filter(Report.status        == status)
    if period: q = q.filter(Report.report_period == period)

    total   = q.count()
    reports = q.order_by(Report.created_at.desc())\
                .offset((page - 1) * limit).limit(limit).all()

    return ReportListResponse(
        data=[ReportResponse.model_validate(r) for r in reports],
        meta=PaginationMeta(total=total, page=page, limit=limit),
    )


@router.get("/periods", response_model=ReportPeriodsResponse,
            summary="List report periods available from real transactions")
def list_report_periods(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(FinancialTransaction.month).filter(FinancialTransaction.month.isnot(None))
    q = apply_department_scope(q, FinancialTransaction.department, current_user)
    rows = q.group_by(FinancialTransaction.month).order_by(func.max(FinancialTransaction.month).desc()).all()
    months = [r.month for r in rows if r.month]
    years = sorted({month[:4] for month in months if len(month) >= 4}, reverse=True)
    return ReportPeriodsResponse(
        monthly=months,
        quarterly=_quarters_from_months(months),
        annual=years,
    )


@router.get("/{report_id}", response_model=ReportResponse,
            summary="Get a report by ID")
def get_report(
    report_id: int,
    db:        Session = Depends(get_db),
    _:         User    = Depends(get_current_user),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return ReportResponse.model_validate(report)


@router.post("/{report_id}/review", response_model=ReportResponse,
             summary="Mark a report as reviewed (manager / principal / admin)")
def review_report(
    report_id:    int,
    body:         ReportActionRequest,
    db:           Session = Depends(get_db),
    current_user: User    = Depends(require_role(*REPORT_REVIEW_ROLES)),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if _status_value(report.status) == ReportStatus.approved.value:
        raise HTTPException(status_code=409, detail="Approved reports cannot be reviewed again")
    if _status_value(report.status) == ReportStatus.reviewed.value:
        raise HTTPException(status_code=409, detail="Report already reviewed")

    report.status      = ReportStatus.reviewed
    report.reviewed_by = current_user.id
    report.approved_by = None
    report.approved_at = None
    db.commit(); db.refresh(report)
    return ReportResponse.model_validate(report)


@router.post("/{report_id}/approve", response_model=ReportResponse,
             summary="Approve a report (principal / admin only)")
def approve_report(
    report_id:    int,
    body:         ReportActionRequest,
    db:           Session = Depends(get_db),
    current_user: User    = Depends(require_role(*REPORT_APPROVE_ROLES)),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if _status_value(report.status) == ReportStatus.approved.value:
        raise HTTPException(status_code=409, detail="Report already approved")
    if _status_value(report.status) != ReportStatus.reviewed.value:
        raise HTTPException(status_code=409, detail="Report must be reviewed before approval")

    report.status      = ReportStatus.approved
    report.approved_by = current_user.id
    report.approved_at = datetime.now(timezone.utc)
    db.commit(); db.refresh(report)
    return ReportResponse.model_validate(report)


@router.post("/{report_id}/reject", response_model=MessageResponse,
             summary="Reject / revert a report to draft (manager / admin)")
def reject_report(
    report_id:    int,
    body:         ReportActionRequest,
    db:           Session = Depends(get_db),
    current_user: User    = Depends(require_role(*REPORT_REVIEW_ROLES)),
):
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    if _status_value(report.status) == ReportStatus.draft.value:
        raise HTTPException(status_code=409, detail="Report is already a draft")

    report.status      = ReportStatus.draft
    report.reviewed_by = None
    report.approved_by = None
    report.approved_at = None
    db.commit(); db.refresh(report)
    return MessageResponse(message=f"Report {report_id} rejected and reverted to draft")
