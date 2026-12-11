import connectPgSimple from "connect-pg-simple";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import session from "express-session";
import helmet from "helmet";
import { checkDatabase, pool } from "./db.js";
import { createApiRouter } from "./routes/api.js";

export function createApp() {
  if (!pool) {
    throw new Error("DATABASE_URL doit être configurée pour démarrer l’API.");
  }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET doit contenir au moins 32 caractères.");
  }

  const app = express();
  const PgSession = connectPgSimple(session);

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:"]
      }
    }
  }));
  app.use(
    cors({
      origin: process.env.FRONTEND_URL || "http://localhost:5500",
      credentials: true
    })
  );
  const allowedOrigin = (process.env.FRONTEND_URL || "http://localhost:5500")
  .trim()
  .replace(/\/+$/, "");

app.use(function (request, response, next) {
  const requestOrigin = (request.get("origin") || "")
    .trim()
    .replace(/\/+$/, "");

  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    requestOrigin !== allowedOrigin
  ) {
    response.status(403).json({ error: "Origine de requête non autorisée." });
    return;
  }
  next();
});
  app.use(express.json({ limit: "1mb" }));
  app.use(session({
    name: "mg.sid",
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 8 * 60 * 60 * 1000
    }
  }));
  app.use("/api/auth/login", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false
  }));
  app.use("/api/auth/register", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-7",
    legacyHeaders: false
  }));

  app.get("/api/health", async function (_request, response, next) {
    try {
      const database = await checkDatabase();
      if (database !== "connected") {
        response.status(503).json({
          status: "unavailable",
          service: "media-graphics-backend",
          database
        });
        return;
      }
      response.json({
        status: "ok",
        service: "media-graphics-backend",
        database
      });
    } catch (error) {
      next(error);
    }
  });

  app.use("/api", createApiRouter());

  app.use("/api", function (_request, response) {
    response.status(404).json({
      error: "Route API introuvable"
    });
  });

  app.use(function (error, _request, response, _next) {
    console.error(error);
    if (error instanceof SyntaxError && "body" in error) {
      response.status(400).json({ error: "Corps JSON invalide." });
      return;
    }
    response.status(500).json({
      error: "Erreur interne du serveur"
    });
  });

  return app;
}
