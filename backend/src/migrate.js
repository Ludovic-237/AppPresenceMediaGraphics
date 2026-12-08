import "dotenv/config";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";

const migrationId = "001_initial_schema";
const migrationPath = new URL("../db/migrations/001_initial_schema.sql", import.meta.url);

if (!pool) {
  throw new Error("DATABASE_URL doit être configurée avant d’exécuter les migrations.");
}

const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(88421001)");
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const existing = await client.query(
    "SELECT 1 FROM schema_migrations WHERE migration_id = $1",
    [migrationId]
  );

  if (existing.rowCount === 0) {
    const sql = await readFile(fileURLToPath(migrationPath), "utf8");
    await client.query(sql);
    await client.query(
      "INSERT INTO schema_migrations (migration_id) VALUES ($1)",
      [migrationId]
    );
    console.log(`Migration ${migrationId} appliquée.`);
  } else {
    console.log(`Migration ${migrationId} déjà appliquée.`);
  }

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
