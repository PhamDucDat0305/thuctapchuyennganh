/* Align candidate_profiles with the Sequelize model and registration flow.
   Run in SSMS against job_viet after migration 006. Safe to run repeatedly. */
USE [job_viet];
GO

IF OBJECT_ID(N'dbo.candidate_profiles', N'U') IS NULL
    THROW 50020, N'Không tìm thấy dbo.candidate_profiles. Hãy chạy migration 006 trước.', 1;
GO

IF COL_LENGTH(N'dbo.candidate_profiles', N'created_at') IS NULL
BEGIN
    ALTER TABLE dbo.candidate_profiles
      ADD created_at DATETIME2(0) NOT NULL
        CONSTRAINT DF_candidate_profiles_created_at DEFAULT (SYSUTCDATETIME()) WITH VALUES;
END;
GO

IF COL_LENGTH(N'dbo.candidate_profiles', N'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.candidate_profiles
      ADD updated_at DATETIME2(0) NOT NULL
        CONSTRAINT DF_candidate_profiles_updated_at DEFAULT (SYSUTCDATETIME()) WITH VALUES;
END;
GO

SELECT name AS column_name
FROM sys.columns
WHERE object_id = OBJECT_ID(N'dbo.candidate_profiles')
ORDER BY column_id;
GO
