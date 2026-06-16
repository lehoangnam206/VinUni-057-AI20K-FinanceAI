"""Role and permission helpers for SchoolFinance AI."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException, status

ROLE_ADMIN = "admin"
ROLE_PRINCIPAL = "principal"
ROLE_FINANCE_MANAGER = "finance_manager"
ROLE_ACCOUNTANT = "accountant"
ROLE_TUITION_OFFICER = "tuition_officer"
ROLE_PROCUREMENT_OFFICER = "procurement_officer"
ROLE_DEPARTMENT_HEAD = "department_head"
ROLE_AUDITOR = "auditor"

ALL_ROLES = (
    ROLE_ADMIN,
    ROLE_PRINCIPAL,
    ROLE_FINANCE_MANAGER,
    ROLE_ACCOUNTANT,
    ROLE_TUITION_OFFICER,
    ROLE_PROCUREMENT_OFFICER,
    ROLE_DEPARTMENT_HEAD,
    ROLE_AUDITOR,
)

USER_VIEW_ROLES = (
    ROLE_ADMIN,
    ROLE_PRINCIPAL,
    ROLE_FINANCE_MANAGER,
    ROLE_AUDITOR,
)
USER_MANAGE_ROLES = (ROLE_ADMIN,)

BUDGET_VIEW_ROLES = ALL_ROLES
BUDGET_MANAGE_ROLES = (ROLE_ADMIN, ROLE_FINANCE_MANAGER)

FILE_IMPORT_ROLES = (
    ROLE_ADMIN,
    ROLE_FINANCE_MANAGER,
    ROLE_ACCOUNTANT,
    ROLE_TUITION_OFFICER,
    ROLE_PROCUREMENT_OFFICER,
)

ALERT_VIEW_ROLES = ALL_ROLES
ALERT_ANALYZE_ROLES = (ROLE_ADMIN, ROLE_FINANCE_MANAGER, ROLE_ACCOUNTANT)
ALERT_MANAGE_ROLES = (ROLE_ADMIN, ROLE_FINANCE_MANAGER, ROLE_ACCOUNTANT)

REPORT_VIEW_ROLES = ALL_ROLES
REPORT_CREATE_ROLES = (
    ROLE_ADMIN,
    ROLE_PRINCIPAL,
    ROLE_FINANCE_MANAGER,
    ROLE_ACCOUNTANT,
)
REPORT_APPROVE_ROLES = (ROLE_ADMIN, ROLE_PRINCIPAL)
REPORT_REVIEW_ROLES = (ROLE_ADMIN, ROLE_PRINCIPAL, ROLE_FINANCE_MANAGER)

READ_ALL_DATA_ROLES = {
    ROLE_ADMIN,
    ROLE_PRINCIPAL,
    ROLE_FINANCE_MANAGER,
    ROLE_ACCOUNTANT,
    ROLE_AUDITOR,
}

DEPARTMENT_SCOPED_ROLES = {
    ROLE_TUITION_OFFICER,
    ROLE_PROCUREMENT_OFFICER,
    ROLE_DEPARTMENT_HEAD,
}


def normalize_role(role: Any) -> str:
    """Return the persisted role code from a string or enum-like value."""
    return getattr(role, "value", role)


def has_any_role(user: Any, roles: tuple[str, ...] | list[str] | set[str]) -> bool:
    return normalize_role(user.role) in set(roles)


def can_read_all_data(user: Any) -> bool:
    return normalize_role(user.role) in READ_ALL_DATA_ROLES


def department_scope(user: Any) -> str | None:
    """Return the only department a scoped role may access, or None for all-data roles."""
    if normalize_role(user.role) not in DEPARTMENT_SCOPED_ROLES:
        return None
    return getattr(user, "department", None)


def assert_department_allowed(user: Any, department: str | None) -> None:
    scope = department_scope(user)
    if scope and department and department.strip() != scope:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{normalize_role(user.role)}' can only access department '{scope}'",
        )


def apply_department_scope(query: Any, department_column: Any, user: Any, requested_department: str | None = None):
    """Apply requested department plus role department scope to a SQLAlchemy query."""
    scope = department_scope(user)
    if scope:
        return query.filter(department_column == scope)
    if requested_department:
        return query.filter(department_column == requested_department)
    return query
