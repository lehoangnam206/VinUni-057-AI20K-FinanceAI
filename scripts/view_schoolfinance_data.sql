/*
  View current SchoolFinance AI data.

  Open this file in SSMS while connected to:
  Server: (localdb)\MSSQLLocalDB
  Database: SchoolFinanceAI

  Press F5 / Execute to refresh after the app creates or updates data.
*/

USE SchoolFinanceAI;
GO

SELECT
    'users' AS table_name,
    COUNT(*) AS total_rows
FROM dbo.users
UNION ALL
SELECT 'uploaded_files', COUNT(*) FROM dbo.uploaded_files
UNION ALL
SELECT 'financial_transactions', COUNT(*) FROM dbo.financial_transactions
UNION ALL
SELECT 'financial_alerts', COUNT(*) FROM dbo.financial_alerts
UNION ALL
SELECT 'budgets', COUNT(*) FROM dbo.budgets
UNION ALL
SELECT 'ai_queries', COUNT(*) FROM dbo.ai_queries
UNION ALL
SELECT 'reports', COUNT(*) FROM dbo.reports;
GO

SELECT TOP 20
    id,
    email,
    full_name,
    role,
    department,
    is_active,
    created_at
FROM dbo.users
ORDER BY id DESC;
GO

SELECT TOP 20
    id,
    transaction_id,
    [date],
    [month],
    department,
    category,
    transaction_type,
    budget_amount,
    actual_amount,
    variance_amount,
    variance_percent,
    status,
    created_at
FROM dbo.financial_transactions
ORDER BY id DESC;
GO

SELECT TOP 20
    b.id,
    b.[month],
    b.department,
    b.category,
    b.allocated_amount,
    b.status,
    u.email AS created_by_email,
    b.created_at,
    b.updated_at
FROM dbo.budgets AS b
LEFT JOIN dbo.users AS u ON u.id = b.created_by
ORDER BY b.id DESC;
GO

SELECT TOP 20
    a.id,
    a.alert_type,
    a.alert_level,
    a.status,
    a.message,
    t.transaction_id,
    t.department,
    t.category,
    a.created_at,
    a.resolved_at
FROM dbo.financial_alerts AS a
INNER JOIN dbo.financial_transactions AS t ON t.id = a.transaction_id
ORDER BY a.id DESC;
GO

SELECT TOP 20
    r.id,
    r.report_title,
    r.report_period,
    r.report_type,
    r.status,
    creator.email AS created_by_email,
    reviewer.email AS reviewed_by_email,
    approver.email AS approved_by_email,
    r.created_at,
    r.approved_at
FROM dbo.reports AS r
LEFT JOIN dbo.users AS creator ON creator.id = r.created_by
LEFT JOIN dbo.users AS reviewer ON reviewer.id = r.reviewed_by
LEFT JOIN dbo.users AS approver ON approver.id = r.approved_by
ORDER BY r.id DESC;
GO

SELECT TOP 20
    id,
    file_name,
    file_type,
    uploaded_by,
    uploaded_at,
    total_rows,
    status,
    error_message
FROM dbo.uploaded_files
ORDER BY id DESC;
GO

SELECT TOP 20
    q.id,
    u.email AS user_email,
    q.question,
    q.answer,
    q.data_source,
    q.created_at
FROM dbo.ai_queries AS q
LEFT JOIN dbo.users AS u ON u.id = q.user_id
ORDER BY q.id DESC;
GO
