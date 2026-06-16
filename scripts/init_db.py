"""
scripts/init_db.py
------------------
Create database schema and default login users only.

Run:
    python scripts/init_db.py
"""

import os
import sys
from datetime import datetime, timezone

import bcrypt
from sqlalchemy import inspect, text

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.database import Base, SessionLocal, engine
from app.models import User, UserRole


DEFAULT_USERS = [
    {
        "full_name": "Quan tri he thong",
        "email": "admin@example.com",
        "password": "password123",
        "department": "System Administration",
        "role": UserRole.admin.value,
    },
    {
        "full_name": "Hieu truong",
        "email": "principal@example.com",
        "password": "password123",
        "department": "Board of Principals",
        "role": UserRole.principal.value,
    },
    {
        "full_name": "Truong phong tai chinh ke toan",
        "email": "manager@example.com",
        "password": "password123",
        "department": "Finance and Accounting Office",
        "role": UserRole.finance_manager.value,
    },
    {
        "full_name": "Nhan vien ke toan",
        "email": "accountant@example.com",
        "password": "password123",
        "department": "Accounting Department",
        "role": UserRole.accountant.value,
    },
    {
        "full_name": "Nhan vien hoc phi",
        "email": "tuition@example.com",
        "password": "password123",
        "department": "Tuition and Fees Office",
        "role": UserRole.tuition_officer.value,
    },
    {
        "full_name": "Nhan vien mua sam co so vat chat",
        "email": "procurement@example.com",
        "password": "password123",
        "department": "Facilities Management",
        "role": UserRole.procurement_officer.value,
    },
    {
        "full_name": "Truong khoa dao tao",
        "email": "department.head@example.com",
        "password": "password123",
        "department": "Academic Affairs Office",
        "role": UserRole.department_head.value,
    },
    {
        "full_name": "Kiem tra noi bo",
        "email": "auditor@example.com",
        "password": "password123",
        "department": "Internal Audit",
        "role": UserRole.auditor.value,
    },
]

LEGACY_USER_UPDATES = {
    "staff@example.com": {
        "full_name": "Nhan vien ke toan",
        "department": "Accounting Department",
        "role": UserRole.accountant.value,
        "is_active": False,
    },
    "leader@example.com": {
        "full_name": "Hieu truong",
        "department": "Board of Principals",
        "role": UserRole.principal.value,
        "is_active": False,
    },
}


def hash_password(plain: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain.encode("utf-8"), salt).decode("utf-8")


def create_tables() -> None:
    print("-" * 55)
    print("Creating database schema...")
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    table_names = inspector.get_table_names()
    if "users" in table_names:
        user_columns = {c["name"] for c in inspector.get_columns("users")}
        if "department" not in user_columns:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD department VARCHAR(150) NULL"))
            print("    Added users.department")
        if "role" in user_columns and engine.dialect.name == "mssql":
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ALTER COLUMN role VARCHAR(50) NOT NULL"))
            print("    Ensured users.role is VARCHAR(50)")

    if "reports" in table_names and engine.dialect.name == "mssql":
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE reports ALTER COLUMN report_title NVARCHAR(300) NOT NULL"))
            conn.execute(text("ALTER TABLE reports ALTER COLUMN content NVARCHAR(MAX) NULL"))
        print("    Ensured reports title/content support Unicode")

    inspector = inspect(engine)
    tables = inspector.get_table_names()
    print(f"Schema ready: {len(tables)} tables")
    for table_name in sorted(tables):
        cols = [c["name"] for c in inspector.get_columns(table_name)]
        print(f"    - {table_name} ({len(cols)} columns)")
    print()


def seed_users(db) -> dict[str, User]:
    print("Seeding default users...")
    user_map: dict[str, User] = {}

    for data in DEFAULT_USERS:
        existing = db.query(User).filter(User.email == data["email"]).first()
        if existing:
            existing.full_name = data["full_name"]
            existing.department = data["department"]
            existing.role = data["role"]
            existing.is_active = True
            print(f"    Updated {data['email']} -> {data['role']}")
            user_map[data["email"]] = existing
            continue

        user = User(
            full_name=data["full_name"],
            email=data["email"],
            password_hash=hash_password(data["password"]),
            department=data["department"],
            role=data["role"],
            is_active=True,
            created_at=datetime.now(timezone.utc),
        )
        db.add(user)
        db.flush()
        print(f"    Created {data['email']} -> {data['role']}")
        user_map[data["email"]] = user

    for email, updates in LEGACY_USER_UPDATES.items():
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            existing.full_name = updates["full_name"]
            existing.department = updates["department"]
            existing.role = updates["role"]
            existing.is_active = updates["is_active"]
            user_map[email] = existing
            print(f"    Migrated legacy user {email} -> {updates['role']}")

    db.commit()
    print()
    return user_map


def verify_db() -> None:
    print("Verifying table counts...")
    tables = [
        "users",
        "uploaded_files",
        "financial_transactions",
        "financial_alerts",
        "ai_queries",
        "reports",
        "budgets",
    ]
    with engine.connect() as conn:
        for table_name in tables:
            count = conn.execute(text(f"SELECT COUNT(*) FROM {table_name}")).scalar()
            print(f"    {table_name:<30} {count:>5} rows")
    print()


if __name__ == "__main__":
    create_tables()

    db = SessionLocal()
    try:
        seed_users(db)
    except Exception as exc:
        db.rollback()
        print(f"Error: {exc}")
        raise
    finally:
        db.close()

    verify_db()
    print("-" * 55)
    print("Database initialization complete.")
    print(f"Database: {engine.url.render_as_string(hide_password=True)}")
    print("-" * 55)
