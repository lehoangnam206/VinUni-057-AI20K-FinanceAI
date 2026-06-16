"""
main.py
-------
FastAPI application entry point.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.routers import auth, users, files, dashboard, alerts, ai, reports, budgets

from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create database schema and default login users only.
    from scripts.init_db import create_tables, seed_users
    from app.database import SessionLocal
    try:
        create_tables()
        db = SessionLocal()
        try:
            seed_users(db)
        finally:
            db.close()
    except Exception as e:
        print(f"Lỗi khởi tạo DB: {e}")
    yield

# ── App factory ───────────────────────────────────────────────────────────────
app = FastAPI(
    lifespan=lifespan,
    title       = "SchoolFinance AI API",
    description = (
        "Backend API cho he thong quan ly tai chinh truong hoc, dai hoc va tieu hoc.\n\n"
        "## Authentication\n"
        "Dung `POST /auth/login` de lay JWT token, sau do them vao header:\n"
        "`Authorization: Bearer <token>`\n\n"
        "## Default school finance users\n"
        "| Email | Password | Role |\n"
        "|-------|----------|------|\n"
        "| admin@example.com | password123 | admin |\n"
        "| principal@example.com | password123 | principal |\n"
        "| manager@example.com | password123 | finance_manager |\n"
        "| accountant@example.com | password123 | accountant |\n"
        "| tuition@example.com | password123 | tuition_officer |\n"
        "| procurement@example.com | password123 | procurement_officer |\n"
        "| department.head@example.com | password123 | department_head |\n"
        "| auditor@example.com | password123 | auditor |"
    ),
    version     = "1.0.0",
    docs_url    = "/docs",
    redoc_url   = "/redoc",
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(files.router)
app.include_router(dashboard.router)
app.include_router(alerts.router)
app.include_router(ai.router)
app.include_router(reports.router)
app.include_router(budgets.router)


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/", tags=["Health"], summary="Health check")
def root():
    return {"status": "ok", "service": "SchoolFinance AI API", "version": "1.0.0"}


@app.get("/health", tags=["Health"], summary="Detailed health check")
def health():
    from app.database import engine
    try:
        with engine.connect() as conn:
            conn.execute(__import__("sqlalchemy").text("SELECT 1"))
        db_status = "connected"
    except Exception as e:
        db_status = f"error: {e}"
    return {"status": "ok", "database": db_status}
