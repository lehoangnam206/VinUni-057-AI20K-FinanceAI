/*
  LocalDB setup for SchoolFinance AI.

  Use this when you connect in SSMS with:
  Server name: (localdb)\MSSQLLocalDB
  Authentication: Windows Authentication
*/

USE master;
GO

IF DB_ID(N'SchoolFinanceAI') IS NULL
BEGIN
    CREATE DATABASE SchoolFinanceAI;
END
GO

SELECT
    @@SERVERNAME AS server_name,
    DB_NAME(DB_ID(N'SchoolFinanceAI')) AS database_name;
GO
