/* Remove legacy candidate profile columns that have no active backend use.
   Populated columns and columns with schema dependencies are preserved. */
USE [job_viet];
GO

SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.candidate_profiles', N'U') IS NULL
        THROW 50021, N'Không tìm thấy dbo.candidate_profiles.', 1;

    DECLARE @targets TABLE (column_name SYSNAME NOT NULL PRIMARY KEY);
    INSERT INTO @targets(column_name)
    VALUES (N'headline'), (N'summary'), (N'experience_years'), (N'search_status');

    DECLARE @column SYSNAME, @column_id INT, @system_type_id INT;
    DECLARE @sql NVARCHAR(MAX), @has_data BIT, @has_dependency BIT;
    DECLARE target_cursor CURSOR LOCAL FAST_FORWARD FOR
        SELECT column_name FROM @targets;
    OPEN target_cursor;
    FETCH NEXT FROM target_cursor INTO @column;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @column_id = COLUMNPROPERTY(OBJECT_ID(N'dbo.candidate_profiles'), @column, 'ColumnId');

        IF @column_id IS NULL
        BEGIN
            PRINT N'Không có dbo.candidate_profiles.' + @column + N'; bỏ qua.';
        END
        ELSE
        BEGIN
            SELECT @system_type_id = system_type_id
            FROM sys.columns
            WHERE object_id = OBJECT_ID(N'dbo.candidate_profiles') AND column_id = @column_id;

            SET @has_data = 0;
            IF @column = N'search_status'
                SET @sql = N'SELECT @found = CASE WHEN EXISTS (SELECT 1 FROM dbo.candidate_profiles WHERE TRY_CONVERT(INT, ' + QUOTENAME(@column) + N') <> 0) THEN 1 ELSE 0 END';
            ELSE IF @system_type_id IN (35, 99, 167, 175, 231, 239)
                SET @sql = N'SELECT @found = CASE WHEN EXISTS (SELECT 1 FROM dbo.candidate_profiles WHERE NULLIF(LTRIM(RTRIM(CONVERT(NVARCHAR(MAX), ' + QUOTENAME(@column) + N'))), N'''') IS NOT NULL) THEN 1 ELSE 0 END';
            ELSE
                SET @sql = N'SELECT @found = CASE WHEN EXISTS (SELECT 1 FROM dbo.candidate_profiles WHERE ' + QUOTENAME(@column) + N' IS NOT NULL) THEN 1 ELSE 0 END';

            EXEC sys.sp_executesql @sql, N'@found BIT OUTPUT', @found = @has_data OUTPUT;

            SET @has_dependency = 0;
            IF EXISTS (
                SELECT 1 FROM sys.foreign_key_columns fkc
                WHERE (fkc.parent_object_id = OBJECT_ID(N'dbo.candidate_profiles') AND fkc.parent_column_id = @column_id)
                   OR (fkc.referenced_object_id = OBJECT_ID(N'dbo.candidate_profiles') AND fkc.referenced_column_id = @column_id)
            ) OR EXISTS (
                SELECT 1 FROM sys.index_columns ic
                WHERE ic.object_id = OBJECT_ID(N'dbo.candidate_profiles') AND ic.column_id = @column_id
            ) OR EXISTS (
                SELECT 1 FROM sys.check_constraints cc
                WHERE cc.parent_object_id = OBJECT_ID(N'dbo.candidate_profiles')
                  AND cc.definition LIKE N'%' + @column + N'%'
            )
                SET @has_dependency = 1;

            IF @has_data = 1
                PRINT N'Giữ dbo.candidate_profiles.' + @column + N' vì còn dữ liệu.';
            ELSE IF @has_dependency = 1
                PRINT N'Giữ dbo.candidate_profiles.' + @column + N' vì còn index/ràng buộc phụ thuộc.';
            ELSE
            BEGIN
                SET @sql = NULL;
                SELECT @sql = N'ALTER TABLE dbo.candidate_profiles DROP CONSTRAINT ' + QUOTENAME(dc.name) + N';'
                FROM sys.default_constraints dc
                WHERE dc.parent_object_id = OBJECT_ID(N'dbo.candidate_profiles')
                  AND dc.parent_column_id = @column_id;
                IF @sql IS NOT NULL EXEC sys.sp_executesql @sql;

                SET @sql = N'ALTER TABLE dbo.candidate_profiles DROP COLUMN ' + QUOTENAME(@column) + N';';
                EXEC sys.sp_executesql @sql;
                PRINT N'Đã xóa dbo.candidate_profiles.' + @column + N'.';
            END;
        END;

        FETCH NEXT FROM target_cursor INTO @column;
    END;

    CLOSE target_cursor;
    DEALLOCATE target_cursor;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF CURSOR_STATUS('local', 'target_cursor') >= 0 CLOSE target_cursor;
    IF CURSOR_STATUS('local', 'target_cursor') > -3 DEALLOCATE target_cursor;
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO

SELECT c.name AS remaining_legacy_column
FROM sys.columns c
WHERE c.object_id = OBJECT_ID(N'dbo.candidate_profiles')
  AND c.name IN (N'headline', N'summary', N'experience_years', N'search_status')
ORDER BY c.name;
GO
