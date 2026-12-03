SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.LearningHubDemoUsers', N'U') IS NULL
    THROW 51000, 'dbo.LearningHubDemoUsers is missing. Apply 002-create-demo-auth-users.sql first.', 1;

IF DATABASE_PRINCIPAL_ID(N'learninghubportal-uami') IS NULL
    CREATE USER [learninghubportal-uami] FROM EXTERNAL PROVIDER;

GRANT SELECT, INSERT ON OBJECT::dbo.LearningHubDemoUsers TO [learninghubportal-uami];

DECLARE @principal_id int = DATABASE_PRINCIPAL_ID(N'learninghubportal-uami');
DECLARE @object_id int = OBJECT_ID(N'dbo.LearningHubDemoUsers', N'U');

SELECT
    DB_NAME() AS DatabaseName,
    CASE WHEN @object_id IS NULL THEN 0 ELSE 1 END AS DemoUsersTableExists,
    MAX(CASE WHEN permission_name = N'SELECT' AND state = N'G' THEN 1 ELSE 0 END) AS HasSelectGrant,
    MAX(CASE WHEN permission_name = N'INSERT' AND state = N'G' THEN 1 ELSE 0 END) AS HasInsertGrant
FROM sys.database_permissions
WHERE class = 1
  AND major_id = @object_id
  AND grantee_principal_id = @principal_id;
