import "dotenv/config";
import bcrypt from "bcryptjs";
import { pool } from "./db.js";

const loginId = (process.env.ADMIN_LOGIN_ID || "").trim().toLowerCase();
const displayName = (process.env.ADMIN_DISPLAY_NAME || "").trim();
const password = process.env.ADMIN_INITIAL_PASSWORD || "";

if (!pool) throw new Error("DATABASE_URL doit être configurée.");
if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !displayName || password.length < 12 || password.length > 1024) {
  throw new Error("Renseignez ADMIN_LOGIN_ID, ADMIN_DISPLAY_NAME et un ADMIN_INITIAL_PASSWORD d’au moins 12 caractères.");
}

try {
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO users (login_id, password_hash, role, display_name, job_title)
     VALUES ($1, $2, 'admin', $3, NULL)
     ON CONFLICT (login_id) DO NOTHING
     RETURNING login_id`,
    [loginId, passwordHash, displayName]
  );
  if (result.rowCount === 0) {
    throw new Error("Cet identifiant existe déjà; aucun mot de passe n’a été modifié.");
  }
  console.log(`Compte administrateur ${loginId} créé.`);
} finally {
  await pool.end();
}
