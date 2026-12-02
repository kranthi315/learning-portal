import sql from 'mssql';

let poolPromise;

function getSqlConfig() {
  const server = process.env.SQL_SERVER?.trim();
  const database = process.env.SQL_DATABASE?.trim();
  if (!server || !database) {
    const error = new Error('Azure SQL is not configured.');
    error.status = 503;
    error.code = 'DATABASE_CONFIGURATION_ERROR';
    throw error;
  }
  return {
    server,
    database,
    options: {
      encrypt: true,
      trustServerCertificate: false,
    },
    authentication: {
      type: 'azure-active-directory-default',
      options: {},
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000,
    },
    requestTimeout: 15000,
    connectionTimeout: 15000,
  };
}

export async function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(getSqlConfig()).catch((error) => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

export { sql };
