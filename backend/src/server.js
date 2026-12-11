import "dotenv/config";
import { createApp } from "./app.js";
import { pool } from "./db.js";

const port = Number(process.env.PORT) || 3001;
if (!pool) {
  throw new Error("DATABASE_URL doit être configurée pour démarrer l’API.");
}
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET doit contenir au moins 32 caractères.");
}

const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend MEDIA GRAPHICS démarré sur le port ${PORT}`);
});
