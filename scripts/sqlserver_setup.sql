/*
  SQL Server setup for SchoolFinance AI.

  Run this file in SSMS or Azure Data Studio as a SQL Server admin.
  Change the password before running.
*/

USE master;
GO

IF DB_ID(N'SchoolFinanceAI') IS NULL
BEGIN
    CREATE DATABASE SchoolFinanceAI;
END
GO

IF SUSER_ID(N'schoolfinance_app') IS NULL
BEGIN
    CREATE LOGIN schoolfinance_app
    WITH PASSWORD = 'ChangeThis_StrongPassword_123!',
         CHECK_POLICY = ON,
         CHECK_EXPIRATION = OFF;
END
GO

USE SchoolFinanceAI;
GO

IF USER_ID(N'schoolfinance_app') IS NULL
BEGIN
    CREATE USER schoolfinance_app FOR LOGIN schoolfinance_app;
END
GO

ALTER ROLE db_datareader ADD MEMBER schoolfinance_app;
ALTER ROLE db_datawriter ADD MEMBER schoolfinance_app;
ALTER ROLE db_ddladmin ADD MEMBER schoolfinance_app;
GO

/*
  After the app has created all tables, you can remove db_ddladmin for runtime:

  USE SchoolFinanceAI;
  ALTER ROLE db_ddladmin DROP MEMBER schoolfinance_app;
*/
