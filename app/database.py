"""
app/database.py
---------------
Database connection configuration using SQLAlchemy.
"""

from sqlalchemy import create_engine, event
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, DeclarativeBase
import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# ── Database URL builder ──────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH  = os.path.join(BASE_DIR, "database", "financial.db")
os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)

def _build_sqlserver_url():
    """Build a SQL Server SQLAlchemy URL from env vars when DATABASE_URL is absent."""
    host = os.getenv("SQLSERVER_HOST")
    database = os.getenv("SQLSERVER_DATABASE")
    if not host or not database:
        return None

    driver = os.getenv("SQLSERVER_DRIVER", "ODBC Driver 18 for SQL Server")
    port = os.getenv("SQLSERVER_PORT", "1433")
    username = os.getenv("SQLSERVER_USERNAME")
    password = os.getenv("SQLSERVER_PASSWORD")
    trusted = os.getenv("SQLSERVER_TRUSTED_CONNECTION", "no").lower() in {"yes", "true", "1"}

    query = {
        "driver": driver,
        "TrustServerCertificate": os.getenv("SQLSERVER_TRUST_SERVER_CERTIFICATE", "yes"),
        "Encrypt": os.getenv("SQLSERVER_ENCRYPT", "yes"),
    }
    if trusted:
        query["Trusted_Connection"] = "yes"

    return URL.create(
        "mssql+pyodbc",
        username=None if trusted else username,
        password=None if trusted else password,
        host=host,
        port=None if "\\" in host else int(port),
        database=database,
        query=query,
    )


DATABASE_URL = os.getenv("DATABASE_URL") or _build_sqlserver_url() or f"sqlite:///{DB_PATH}"

# Render PostgreSQL connection string often starts with postgres://
# SQLAlchemy 1.4+ requires postgresql://
if isinstance(DATABASE_URL, str) and DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

connect_args = {}
database_url_text = str(DATABASE_URL)
if database_url_text.startswith("sqlite"):
    connect_args["check_same_thread"] = False

# ── Engine ────────────────────────────────────────────────────────────────────
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    echo=False,
    pool_pre_ping=True,
    future=True,
)

# Bật FOREIGN KEY enforcement cho SQLite
if database_url_text.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_conn, _connection_record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

# ── Session factory ───────────────────────────────────────────────────────────
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# ── Base class dùng cho tất cả models ─────────────────────────────────────────
class Base(DeclarativeBase):
    pass

# ── Dependency dùng với FastAPI ───────────────────────────────────────────────
def get_db():
    """Yield a database session and ensure it is closed after use."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
