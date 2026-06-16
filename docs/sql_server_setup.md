# SQL Server Setup - SchoolFinance AI

Huong dan nay chuyen backend tu SQLite sang SQL Server nhung van giu toan bo API hien co.

## 1. Cai SQL Server

Tren Windows, cai cac thanh phan sau:

- SQL Server Developer hoac SQL Server Express
- SQL Server Management Studio (SSMS) hoac Azure Data Studio
- Microsoft ODBC Driver 18 for SQL Server

## 2. Tao database

Ban dang dung LocalDB + Windows Authentication:

- Server name: `(localdb)\MSSQLLocalDB`
- Database: `SchoolFinanceAI`
- Authentication: Windows Authentication
- Driver: `ODBC Driver 18 for SQL Server`

Cach nhanh nhat trong terminal:

```bash
sqlcmd -S "(localdb)\MSSQLLocalDB" -E -i scripts/localdb_setup.sql
```

Hoac mo SSMS, ket noi vao `(localdb)\MSSQLLocalDB` bang Windows Authentication, roi chay file:

```sql
-- scripts/localdb_setup.sql
```

Voi LocalDB/Windows Authentication, ban khong can tao SQL Login rieng. Tai khoan Windows dang chay app se co quyen tren database do ban tao.

## 3. Tuy chon: tao database va app user cho SQL Server that

Mo SSMS bang tai khoan admin SQL Server, sau do chay:

```sql
-- File co san trong repo:
-- scripts/sqlserver_setup.sql
```

Script nay tao:

- Database: `SchoolFinanceAI`
- Login: `schoolfinance_app`
- User trong database: `schoolfinance_app`
- Quyen tao bang/ghi/doc du lieu de chay `python scripts/init_db.py`

Sau khi da tao bang xong, production co the go quyen `db_ddladmin` va chi giu `db_datareader`, `db_datawriter`.

## 4. Cau hinh .env

File `.env` tren may nay da duoc cau hinh theo LocalDB cua ban:

```env
SQLSERVER_HOST=(localdb)\MSSQLLocalDB
SQLSERVER_DATABASE=SchoolFinanceAI
SQLSERVER_TRUSTED_CONNECTION=yes
SQLSERVER_DRIVER=ODBC Driver 18 for SQL Server
SQLSERVER_ENCRYPT=yes
SQLSERVER_TRUST_SERVER_CERTIFICATE=no
```

Neu sau nay chuyen sang SQL Server Express hoac server that, sua `.env` theo vi du ben duoi.

SQL Login:

```env
SQLSERVER_HOST=localhost
SQLSERVER_PORT=1433
SQLSERVER_DATABASE=SchoolFinanceAI
SQLSERVER_USERNAME=schoolfinance_app
SQLSERVER_PASSWORD=ChangeThis_StrongPassword_123!
SQLSERVER_DRIVER=ODBC Driver 18 for SQL Server
SQLSERVER_ENCRYPT=yes
SQLSERVER_TRUST_SERVER_CERTIFICATE=yes
```

Windows Authentication:

```env
SQLSERVER_HOST=localhost\SQLEXPRESS
SQLSERVER_DATABASE=SchoolFinanceAI
SQLSERVER_TRUSTED_CONNECTION=yes
SQLSERVER_DRIVER=ODBC Driver 18 for SQL Server
SQLSERVER_ENCRYPT=yes
SQLSERVER_TRUST_SERVER_CERTIFICATE=yes
```

Neu muon dung mot chuoi ket noi duy nhat:

```env
DATABASE_URL=mssql+pyodbc://schoolfinance_app:ChangeThis_StrongPassword_123!@localhost:1433/SchoolFinanceAI?driver=ODBC+Driver+18+for+SQL+Server&Encrypt=yes&TrustServerCertificate=yes
```

## 5. Cai dependency va tao bang

```bash
pip install -r requirements.txt
python scripts/init_db.py
```

Lenh `init_db.py` se tao cac bang chinh:

- `users`
- `uploaded_files`
- `financial_transactions`
- `financial_alerts`
- `budgets`
- `ai_queries`
- `reports`

Ten bang `financial_transactions` duoc giu lai de khong pha vo API/schema hien co, nhung trong UI va nghiep vu day la cac ban ghi thu chi truong hoc.

Mac dinh script chi tao schema va tai khoan dang nhap trong bang `users`.
Nhung bang nghiep vu nhu `financial_transactions`, `budgets`, `reports`,
`uploaded_files`, `financial_alerts`, `ai_queries` se de trong cho den khi
nguoi dung them/upload/chinh sua du lieu tren web.

## 6. Chay backend

```bash
uvicorn main:app --reload
```

Kiem tra:

- API docs: `http://localhost:8000/docs`
- Health: `http://localhost:8000/health`

## 7. Vai tro va phong ban

Bang `users` da co cot `department` de gan tai khoan voi don vi truong. Tai khoan mac dinh:

| Email | Role | Department | Chuc nang chinh |
|---|---|---|---|
| `admin@example.com` | `admin` | System Administration | Quan ly tai khoan, phan quyen, ngan sach, toan quyen |
| `principal@example.com` | `principal` | Board of Principals | Xem tong quan, theo doi ngan sach, phe duyet bao cao |
| `manager@example.com` | `finance_manager` | Finance and Accounting Office | Quan ly ngan sach, canh bao, bao cao, phan tich tai chinh |
| `accountant@example.com` | `accountant` | Accounting Department | Nhap du lieu thu chi, kiem tra so lieu, xu ly canh bao |
| `tuition@example.com` | `tuition_officer` | Tuition and Fees Office | Theo doi hoc phi, khoan thu va du lieu phong hoc phi |
| `procurement@example.com` | `procurement_officer` | Facilities Management | Theo doi mua sam, sua chua, thiet bi va co so vat chat |
| `department.head@example.com` | `department_head` | Academic Affairs Office | Xem ngan sach va tinh hinh don vi minh phu trach |
| `auditor@example.com` | `auditor` | Internal Audit | Kiem tra noi bo, chi doc/doi chieu du lieu |

Mat khau mac dinh cua cac tai khoan tren la `password123`.
Hai tai khoan legacy `staff@example.com` va `leader@example.com` neu da ton tai se bi khoa de tranh nham lan voi role cu.

Chatbot/AI ask duoc mo cho moi role. Viec tao bao cao AI, phe duyet bao cao, tao/sua ngan sach, upload file va quan ly user se bi chan theo role.

Goi y phong ban/don vi truong:

- Tuition and Fees Office
- Accounting Department
- Academic Affairs Office
- Student Affairs Office
- Library and Learning Center
- Facilities Management
- Admissions Office
- Primary School Office
- Board of Principals

## 8. Cau hoi can ban xac nhan khi ket noi that

Can 5 thong tin:

1. SQL Server host/instance, vi du `localhost`, `localhost\SQLEXPRESS`, hoac IP server.
2. Ten database, vi du `SchoolFinanceAI`.
3. Dung SQL Login hay Windows Authentication.
4. Username/password neu dung SQL Login.
5. Driver da cai: thuong la `ODBC Driver 18 for SQL Server`.
