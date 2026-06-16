/*
  Clear business data from SchoolFinanceAI while keeping login users.

  This removes demo/imported data from:
  - uploaded_files
  - financial_transactions
  - financial_alerts
  - budgets
  - ai_queries
  - reports

  It does not delete dbo.users.
*/

USE SchoolFinanceAI;
GO

DELETE FROM dbo.financial_alerts;
DELETE FROM dbo.reports;
DELETE FROM dbo.ai_queries;
DELETE FROM dbo.budgets;
DELETE FROM dbo.financial_transactions;
DELETE FROM dbo.uploaded_files;
GO

DBCC CHECKIDENT ('dbo.financial_alerts', RESEED, 0);
DBCC CHECKIDENT ('dbo.reports', RESEED, 0);
DBCC CHECKIDENT ('dbo.ai_queries', RESEED, 0);
DBCC CHECKIDENT ('dbo.budgets', RESEED, 0);
DBCC CHECKIDENT ('dbo.financial_transactions', RESEED, 0);
DBCC CHECKIDENT ('dbo.uploaded_files', RESEED, 0);
GO

SELECT 'users' AS table_name, COUNT(*) AS total_rows FROM dbo.users
UNION ALL SELECT 'uploaded_files', COUNT(*) FROM dbo.uploaded_files
UNION ALL SELECT 'financial_transactions', COUNT(*) FROM dbo.financial_transactions
UNION ALL SELECT 'financial_alerts', COUNT(*) FROM dbo.financial_alerts
UNION ALL SELECT 'budgets', COUNT(*) FROM dbo.budgets
UNION ALL SELECT 'ai_queries', COUNT(*) FROM dbo.ai_queries
UNION ALL SELECT 'reports', COUNT(*) FROM dbo.reports;
GO
