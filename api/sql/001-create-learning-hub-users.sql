CREATE TABLE dbo.LearningHubUsers (
    UserId UNIQUEIDENTIFIER NOT NULL CONSTRAINT DF_LearningHubUsers_UserId DEFAULT NEWSEQUENTIALID(),
    TenantId UNIQUEIDENTIFIER NOT NULL,
    EntraObjectId UNIQUEIDENTIFIER NOT NULL,
    Email NVARCHAR(320) NOT NULL,
    DisplayName NVARCHAR(200) NOT NULL,
    Role VARCHAR(20) NULL,
    Status VARCHAR(20) NOT NULL CONSTRAINT DF_LearningHubUsers_Status DEFAULT 'Pending',
    ProfileJson NVARCHAR(MAX) NULL,
    CreatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubUsers_CreatedAt DEFAULT SYSUTCDATETIME(),
    UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubUsers_UpdatedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_LearningHubUsers PRIMARY KEY (UserId),
    CONSTRAINT UQ_LearningHubUsers_Tenant_Object UNIQUE (TenantId, EntraObjectId),
    CONSTRAINT CK_LearningHubUsers_Role CHECK (Role IS NULL OR Role IN ('Student', 'Instructor', 'Administrator')),
    CONSTRAINT CK_LearningHubUsers_Status CHECK (Status IN ('Pending', 'Active', 'Disabled')),
    CONSTRAINT CK_LearningHubUsers_ActiveHasRole CHECK (Status <> 'Active' OR Role IS NOT NULL),
    CONSTRAINT CK_LearningHubUsers_ProfileJson CHECK (ProfileJson IS NULL OR ISJSON(ProfileJson) = 1)
);

CREATE INDEX IX_LearningHubUsers_Status_DisplayName
    ON dbo.LearningHubUsers (Status, DisplayName)
    INCLUDE (Email, Role, TenantId, EntraObjectId);

CREATE TABLE dbo.LearningHubUserAccessAudit (
    AuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_LearningHubUserAccessAudit PRIMARY KEY,
    TenantId UNIQUEIDENTIFIER NOT NULL,
    ActorEntraObjectId UNIQUEIDENTIFIER NOT NULL,
    TargetUserId UNIQUEIDENTIFIER NOT NULL,
    PreviousRole VARCHAR(20) NULL,
    PreviousStatus VARCHAR(20) NOT NULL,
    NewRole VARCHAR(20) NOT NULL,
    NewStatus VARCHAR(20) NOT NULL,
    ChangedAt DATETIME2(3) NOT NULL CONSTRAINT DF_LearningHubUserAccessAudit_ChangedAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_LearningHubUserAccessAudit_User FOREIGN KEY (TargetUserId)
      REFERENCES dbo.LearningHubUsers (UserId),
    CONSTRAINT CK_LearningHubUserAccessAudit_PreviousRole
      CHECK (PreviousRole IS NULL OR PreviousRole IN ('Student', 'Instructor', 'Administrator')),
    CONSTRAINT CK_LearningHubUserAccessAudit_NewRole
      CHECK (NewRole IN ('Student', 'Instructor', 'Administrator')),
    CONSTRAINT CK_LearningHubUserAccessAudit_PreviousStatus
      CHECK (PreviousStatus IN ('Pending', 'Active', 'Disabled')),
    CONSTRAINT CK_LearningHubUserAccessAudit_NewStatus
      CHECK (NewStatus IN ('Active', 'Disabled'))
);

CREATE INDEX IX_LearningHubUserAccessAudit_Tenant_ChangedAt
    ON dbo.LearningHubUserAccessAudit (TenantId, ChangedAt DESC);

-- Bootstrap the first trusted administrator manually after confirming their Entra tenant and object IDs.
-- Never grant this role from client input or an unverified email address.
