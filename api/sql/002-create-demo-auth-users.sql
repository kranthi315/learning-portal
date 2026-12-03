IF OBJECT_ID('dbo.LearningHubDemoUsers', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.LearningHubDemoUsers (
        DemoUserId UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_LearningHubDemoUsers_UserId DEFAULT NEWSEQUENTIALID(),
        Email NVARCHAR(320) NOT NULL,
        DisplayName NVARCHAR(200) NOT NULL,
        PasswordHash VARCHAR(100) NOT NULL,
        Role VARCHAR(20) NOT NULL,
        Status VARCHAR(20) NOT NULL CONSTRAINT DF_LearningHubDemoUsers_Status DEFAULT 'Active',
        CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubDemoUsers_CreatedAt DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubDemoUsers_UpdatedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_LearningHubDemoUsers PRIMARY KEY (DemoUserId),
        CONSTRAINT UQ_LearningHubDemoUsers_Email UNIQUE (Email),
        CONSTRAINT CK_LearningHubDemoUsers_Role CHECK (Role IN ('Student', 'Instructor', 'Administrator')),
        CONSTRAINT CK_LearningHubDemoUsers_Status CHECK (Status IN ('Active', 'Disabled'))
    );
END;

IF OBJECT_ID('dbo.LearningHubDemoUserAccessAudit', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.LearningHubDemoUserAccessAudit (
        AuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LearningHubDemoUserAccessAudit PRIMARY KEY,
        ActorDemoUserId UNIQUEIDENTIFIER NOT NULL,
        TargetDemoUserId UNIQUEIDENTIFIER NOT NULL,
        PreviousRole VARCHAR(20) NOT NULL,
        PreviousStatus VARCHAR(20) NOT NULL,
        NewRole VARCHAR(20) NOT NULL,
        NewStatus VARCHAR(20) NOT NULL,
        ChangedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubDemoUserAccessAudit_ChangedAt DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_LearningHubDemoUserAccessAudit_Actor FOREIGN KEY (ActorDemoUserId)
          REFERENCES dbo.LearningHubDemoUsers (DemoUserId),
        CONSTRAINT FK_LearningHubDemoUserAccessAudit_Target FOREIGN KEY (TargetDemoUserId)
          REFERENCES dbo.LearningHubDemoUsers (DemoUserId),
        CONSTRAINT CK_LearningHubDemoUserAccessAudit_PreviousRole
          CHECK (PreviousRole IN ('Student', 'Instructor', 'Administrator')),
        CONSTRAINT CK_LearningHubDemoUserAccessAudit_NewRole
          CHECK (NewRole IN ('Student', 'Instructor', 'Administrator')),
        CONSTRAINT CK_LearningHubDemoUserAccessAudit_PreviousStatus
          CHECK (PreviousStatus IN ('Active', 'Disabled')),
        CONSTRAINT CK_LearningHubDemoUserAccessAudit_NewStatus
          CHECK (NewStatus IN ('Active', 'Disabled'))
    );

    CREATE INDEX IX_LearningHubDemoUserAccessAudit_Target_ChangedAt
        ON dbo.LearningHubDemoUserAccessAudit (TargetDemoUserId, ChangedAt DESC);
END;

IF NOT EXISTS (SELECT 1 FROM dbo.LearningHubDemoUsers WHERE Email = N'admin@learninghub.demo')
BEGIN
    INSERT INTO dbo.LearningHubDemoUsers (Email, DisplayName, PasswordHash, Role)
    VALUES (N'admin@learninghub.demo', N'Demo Administrator',
      '$2b$12$Om8ory9NwDJpCXakfo1yve6p9kLSm.6CU0IVE6yMiSW9sn/i77W92', 'Administrator');
END;
ELSE
BEGIN
    UPDATE dbo.LearningHubDemoUsers
    SET DisplayName = N'Demo Administrator',
        PasswordHash = '$2b$12$Om8ory9NwDJpCXakfo1yve6p9kLSm.6CU0IVE6yMiSW9sn/i77W92',
        Role = 'Administrator',
        Status = 'Active',
        UpdatedAt = SYSUTCDATETIME()
    WHERE Email = N'admin@learninghub.demo';
END;

IF NOT EXISTS (SELECT 1 FROM dbo.LearningHubDemoUsers WHERE Email = N'instructor@learninghub.demo')
BEGIN
    INSERT INTO dbo.LearningHubDemoUsers (Email, DisplayName, PasswordHash, Role)
    VALUES (N'instructor@learninghub.demo', N'Demo Instructor',
      '$2b$12$31QHL9lXOug/24281Hgw0ewbLEb0bGQtA3y62NiW5czfYOS9gdvkW', 'Instructor');
END;
ELSE
BEGIN
    UPDATE dbo.LearningHubDemoUsers
    SET DisplayName = N'Demo Instructor',
        PasswordHash = '$2b$12$31QHL9lXOug/24281Hgw0ewbLEb0bGQtA3y62NiW5czfYOS9gdvkW',
        Role = 'Instructor',
        Status = 'Active',
        UpdatedAt = SYSUTCDATETIME()
    WHERE Email = N'instructor@learninghub.demo';
END;

IF NOT EXISTS (SELECT 1 FROM dbo.LearningHubDemoUsers WHERE Email = N'student@learninghub.demo')
BEGIN
    INSERT INTO dbo.LearningHubDemoUsers (Email, DisplayName, PasswordHash, Role)
    VALUES (N'student@learninghub.demo', N'Demo Student',
      '$2b$12$a4Q.qbMrwzw5nyNYp6AqjOAY7ct5z/3DTQ9wwt0pNQ3cSkzTpmpFS', 'Student');
END;
ELSE
BEGIN
    UPDATE dbo.LearningHubDemoUsers
    SET DisplayName = N'Demo Student',
        PasswordHash = '$2b$12$a4Q.qbMrwzw5nyNYp6AqjOAY7ct5z/3DTQ9wwt0pNQ3cSkzTpmpFS',
        Role = 'Student',
        Status = 'Active',
        UpdatedAt = SYSUTCDATETIME()
    WHERE Email = N'student@learninghub.demo';
END;
