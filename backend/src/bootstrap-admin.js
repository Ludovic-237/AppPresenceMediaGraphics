import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";

const loginId = (process.env.ADMIN_LOGIN_ID || "").trim().toLowerCase();
const displayName = (process.env.ADMIN_DISPLAY_NAME || "").trim();
const password = process.env.ADMIN_INITIAL_PASSWORD || "";
const resetExistingAdmin = process.env.ADMIN_RESET_PASSWORD === "true";

if (!pool) throw new Error("DATABASE_URL doit être configurée.");
if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !displayName || password.length < 12 || password.length > 1024) {
  throw new Error("Renseignez ADMIN_LOGIN_ID, ADMIN_DISPLAY_NAME et un ADMIN_INITIAL_PASSWORD d’au moins 12 caractères.");
}

try {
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
  if (result.rowCount === 0) {
    const existing = await pool.query(
      "SELECT role FROM users WHERE login_id = $1",
      [loginId]
    );
    if (existing.rows[0] && existing.rows[0].role === "admin") {
      throw new Error("Cet administrateur existe déjà. Définissez ADMIN_RESET_PASSWORD=true pour réinitialiser son mot de passe.");
    }
    if (existing.rows[0]) {
      throw new Error("Cet identifiant existe déjà pour un compte membre; aucun mot de passe n’a été modifié.");
    }
    throw new Error("Impossible de créer le compte administrateur.");
  }
  console.log(resetExistingAdmin
    ? `Compte administrateur ${loginId} créé ou mot de passe réinitialisé.`
    : `Compte administrateur ${loginId} créé.`);
} finally {
  await pool.end();
}
