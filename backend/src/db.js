import pg from "pg";

const { Pool } = pg;

const databaseUrl = (process.env.DATABASE_URL || "").trim().replace(/^<(.+)>$/, "$1");
export const isDatabaseConfigured = Boolean(databaseUrl);

let isLocalDatabase = false;
try {
  isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(
    new URL(databaseUrl).hostname
  );
} catch {
  isLocalDatabase = false;
}

export const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl: isLocalDatabase ? false : { rejectUnauthorized: false },
    })
  : null;

export async function checkDatabase() {
  if (!pool) return "not_configured";
  await pool.query("SELECT 1");
  return "connected";
}