import { getPool, sql } from './database.js';

export const applicationRoles = ['Student', 'Instructor', 'Administrator'];

export async function ensureUser(principal) {
  if (!principal.email || !principal.displayName) {
    const error = new Error('The identity provider did not return a user email and display name.');
    error.status = 403;
    error.code = 'PROFILE_CLAIMS_REQUIRED';
    throw error;
  }
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const request = new sql.Request(transaction);
    request.input('tenantId', sql.UniqueIdentifier, principal.tenantId);
    request.input('objectId', sql.UniqueIdentifier, principal.objectId);
    request.input('email', sql.NVarChar(320), principal.email);
    request.input('displayName', sql.NVarChar(200), principal.displayName);
    await request.query(`
      IF NOT EXISTS (
        SELECT 1 FROM dbo.LearningHubUsers WITH (UPDLOCK, HOLDLOCK)
        WHERE TenantId = @tenantId AND EntraObjectId = @objectId
      )
      BEGIN
        INSERT INTO dbo.LearningHubUsers (TenantId, EntraObjectId, Email, DisplayName, Role, Status)
        VALUES (@tenantId, @objectId, @email, @displayName, NULL, 'Pending');
      END
      ELSE
      BEGIN
        UPDATE dbo.LearningHubUsers
        SET Email = @email, DisplayName = @displayName, UpdatedAt = SYSUTCDATETIME()
        WHERE TenantId = @tenantId AND EntraObjectId = @objectId;
      END
    `);
    const userResult = await new sql.Request(transaction)
      .input('tenantId', sql.UniqueIdentifier, principal.tenantId)
      .input('objectId', sql.UniqueIdentifier, principal.objectId)
      .query(`
        SELECT UserId, Email, DisplayName, Role, Status, ProfileJson
        FROM dbo.LearningHubUsers
        WHERE TenantId = @tenantId AND EntraObjectId = @objectId
      `);
    await transaction.commit();
    return userResult.recordset[0];
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

export function serializeUser(user) {
  const profile = parseProfile(user.ProfileJson);
  return {
    userId: user.UserId,
    email: user.Email,
    displayName: profile.displayName || user.DisplayName,
    role: user.Role,
    status: user.Status,
    profile,
  };
}

function parseProfile(value) {
  if (!value) return {};
  try {
    const profile = JSON.parse(value);
    return profile && typeof profile === 'object' && !Array.isArray(profile) ? profile : {};
  } catch {
    return {};
  }
}

export async function requireActiveUser(principal) {
  const user = await ensureUser(principal);
  if (user.Status !== 'Active' || !applicationRoles.includes(user.Role)) {
    const error = new Error(user.Status === 'Disabled'
      ? 'This Learning Hub account is disabled. Contact your administrator.'
      : 'This account is awaiting administrator approval.');
    error.status = 403;
    error.code = user.Status === 'Disabled' ? 'ACCOUNT_DISABLED' : 'ACCOUNT_PENDING';
    throw error;
  }
  return user;
}

export async function updateUserProfile(principal, profile) {
  const allowedKeys = ['displayName', 'phone', 'department', 'designation', 'employeeId', 'manager'];
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)
    || Object.keys(profile).some((key) => !allowedKeys.includes(key))
    || Object.values(profile).some((value) => typeof value !== 'string' || value.length > 200)) {
    const error = new Error('Profile fields are invalid.');
    error.status = 400;
    error.code = 'INVALID_PROFILE';
    throw error;
  }

  const currentUser = await requireActiveUser(principal);
  const currentProfile = parseProfile(currentUser.ProfileJson);
  const updatedProfile = { ...currentProfile, ...profile };
  const pool = await getPool();
  const result = await pool.request()
    .input('tenantId', sql.UniqueIdentifier, principal.tenantId)
    .input('objectId', sql.UniqueIdentifier, principal.objectId)
    .input('profile', sql.NVarChar(sql.MAX), JSON.stringify(updatedProfile))
    .query(`
      UPDATE dbo.LearningHubUsers
      SET ProfileJson = @profile, UpdatedAt = SYSUTCDATETIME()
      WHERE TenantId = @tenantId AND EntraObjectId = @objectId AND Status = 'Active';
      SELECT UserId, Email, DisplayName, Role, Status, ProfileJson
      FROM dbo.LearningHubUsers
      WHERE TenantId = @tenantId AND EntraObjectId = @objectId
    `);
  return serializeUser(result.recordset[0]);
}

export async function listUsers(tenantId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('tenantId', sql.UniqueIdentifier, tenantId)
    .query(`
    SELECT TOP (500) UserId, Email, DisplayName, Role, Status, ProfileJson
    FROM dbo.LearningHubUsers
    WHERE TenantId = @tenantId
    ORDER BY CASE Status WHEN 'Pending' THEN 0 WHEN 'Active' THEN 1 ELSE 2 END, DisplayName
  `);
  return result.recordset.map(serializeUser);
}

export async function updateManagedUser(principal, userId, changes) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)
    || !changes || typeof changes !== 'object' || Array.isArray(changes)
    || Object.keys(changes).some((key) => !['role', 'status'].includes(key))
    || !applicationRoles.includes(changes.role)
    || !['Active', 'Disabled'].includes(changes.status)) {
    const error = new Error('A valid user id, role, and status are required.');
    error.status = 400;
    error.code = 'INVALID_USER_UPDATE';
    throw error;
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const adminRequest = new sql.Request(transaction)
      .input('tenantId', sql.UniqueIdentifier, principal.tenantId)
      .input('objectId', sql.UniqueIdentifier, principal.objectId);
    const adminResult = await adminRequest.query(`
      SELECT UserId, Role, Status FROM dbo.LearningHubUsers WITH (UPDLOCK, HOLDLOCK)
      WHERE TenantId = @tenantId AND EntraObjectId = @objectId
    `);
    const administrator = adminResult.recordset[0];
    if (!administrator || administrator.Role !== 'Administrator' || administrator.Status !== 'Active') {
      const error = new Error('Administrator access is required.');
      error.status = 403;
      error.code = 'ADMIN_REQUIRED';
      throw error;
    }
    if (administrator.UserId.toLowerCase() === userId.toLowerCase()
      && (changes.role !== 'Administrator' || changes.status !== 'Active')) {
      const error = new Error('You cannot remove your own active administrator access.');
      error.status = 400;
      error.code = 'SELF_DEMOTION_BLOCKED';
      throw error;
    }

    const updateRequest = new sql.Request(transaction)
      .input('userId', sql.UniqueIdentifier, userId)
      .input('tenantId', sql.UniqueIdentifier, principal.tenantId)
      .input('actorObjectId', sql.UniqueIdentifier, principal.objectId)
      .input('role', sql.VarChar(20), changes.role)
      .input('status', sql.VarChar(20), changes.status);
    const updateResult = await updateRequest.query(`
      DECLARE @previousRole VARCHAR(20), @previousStatus VARCHAR(20);
      SELECT @previousRole = Role, @previousStatus = Status
      FROM dbo.LearningHubUsers WITH (UPDLOCK, HOLDLOCK)
      WHERE UserId = @userId AND TenantId = @tenantId;
      IF @previousStatus IS NOT NULL
      BEGIN
        UPDATE dbo.LearningHubUsers
        SET Role = @role, Status = @status, UpdatedAt = SYSUTCDATETIME()
        WHERE UserId = @userId AND TenantId = @tenantId;
        INSERT INTO dbo.LearningHubUserAccessAudit
          (TenantId, ActorEntraObjectId, TargetUserId, PreviousRole, PreviousStatus, NewRole, NewStatus)
        VALUES
          (@tenantId, @actorObjectId, @userId, @previousRole, @previousStatus, @role, @status);
      END
      SELECT UserId, Email, DisplayName, Role, Status, ProfileJson
      FROM dbo.LearningHubUsers WHERE UserId = @userId AND TenantId = @tenantId
    `);
    const target = updateResult.recordset[0];
    if (!target) {
      const error = new Error('The requested user was not found.');
      error.status = 404;
      error.code = 'USER_NOT_FOUND';
      throw error;
    }
    await transaction.commit();
    return serializeUser(target);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}
