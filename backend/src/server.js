import "dotenv/config";
import bcrypt from "bcryptjs";
import { createApp } from "./app.js";
import { pool } from "./db.js";

const port = Number(process.env.PORT) || 3001;
if (!pool) {
  throw new Error("DATABASE_URL doit être configurée pour démarrer l’API.");
}
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET doit contenir au moins 32 caractères.");
}

async function bootstrapAdmin() {
  const password = process.env.ADMIN_INITIAL_PASSWORD || "";
  if (!password) return;

  const loginId = (process.env.ADMIN_LOGIN_ID || "").trim().toLowerCase();
  const displayName = (process.env.ADMIN_DISPLAY_NAME || "").trim();
  const resetExistingAdmin = process.env.ADMIN_RESET_PASSWORD === "true";
  if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !displayName ||
      password.length < 12 || password.length > 1024) {
    throw new Error("Les variables administrateur sont invalides.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO users (login_id, password_hash, role, display_name, job_title)
     VALUES ($1, $2, 'admin', $3, NULL)
     ON CONFLICT (login_id) DO UPDATE
       SET password_hash = EXCLUDED.password_hash
       WHERE users.role = 'admin' AND $4::boolean
     RETURNING login_id`,
    [loginId, passwordHash, displayName, resetExistingAdmin]
  );

  if (result.rowCount > 0) {
    console.log(resetExistingAdmin
      ? `Compte administrateur ${loginId} créé ou mot de passe réinitialisé.`
      : `Compte administrateur ${loginId} créé.`);
    return;
  }

  const existing = await pool.query(
    "SELECT role FROM users WHERE login_id = $1",
    [loginId]
  );
  if (existing.rows[0] && existing.rows[0].role !== "admin") {
    throw new Error("Cet identifiant est déjà utilisé par un compte membre.");
  }
  console.log(`Compte administrateur ${loginId} déjà présent; mot de passe inchangé.`);
}

await bootstrapAdmin();

const app = createApp();

app.listen(port, "0.0.0.0", function () {
  console.log(`Backend MEDIA GRAPHICS démarré sur le port ${port}`);
});
