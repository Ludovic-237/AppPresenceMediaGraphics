import bcrypt from "bcryptjs";
import express from "express";
import { pool } from "../db.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { getBusinessDateTime, isLateArrival, isValidDate } from "../utils/attendance.js";

const businessTimeZone = process.env.BUSINESS_TIME_ZONE || "UTC";

function publicUser(user) {
  return {
    id: user.id,
    loginId: user.login_id,
    role: user.role,
    displayName: user.display_name,
    jobTitle: user.job_title
  };
}

function localTimeColumn(column, timeZoneParameter) {
  return `to_char(${column} AT TIME ZONE ${timeZoneParameter || "$1"}, 'HH24:MI')`;
}

function sendDatabaseError(error, response, next) {
  if (error.code === "23505") {
    response.status(409).json({ error: "Cet identifiant existe déjà." });
    return;
  }
  next(error);
}

export function createApiRouter() {
  const router = express.Router();

  router.post("/auth/register", async function (request, response, next) {
    try {
      const body = request.body && typeof request.body === "object" ? request.body : {};
      const loginId = typeof body.loginId === "string" ? body.loginId.trim().toLowerCase() : "";
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      const jobTitle = typeof body.jobTitle === "string" ? body.jobTitle.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !displayName || displayName.length > 120 ||
          !jobTitle || jobTitle.length > 120 || password.length < 12 || password.length > 1024) {
        response.status(400).json({
          error: "Identifiant valide, nom, poste et mot de passe d’au moins 12 caractères requis."
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const result = await pool.query(
        `INSERT INTO users (login_id, password_hash, role, display_name, job_title)
         VALUES ($1, $2, 'staff', $3, $4)
         RETURNING id, login_id, role, display_name, job_title`,
        [loginId, passwordHash, displayName, jobTitle]
      );
      response.status(201).json({ user: publicUser(result.rows[0]) });
    } catch (error) {
      sendDatabaseError(error, response, next);
    }
  });

  router.post("/auth/login", async function (request, response, next) {
    try {
      const body = request.body && typeof request.body === "object" ? request.body : {};
      const loginId = typeof body.loginId === "string" ? body.loginId.trim().toLowerCase() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !password || password.length > 1024) {
        response.status(400).json({ error: "Identifiant et mot de passe requis." });
        return;
      }

      const result = await pool.query(
        "SELECT id, login_id, password_hash, role, display_name, job_title FROM users WHERE login_id = $1 AND active = TRUE",
        [loginId]
      );
      const user = result.rows[0];
      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        response.status(401).json({ error: "Identifiant ou mot de passe incorrect." });
        return;
      }

      await new Promise(function (resolve, reject) {
        request.session.regenerate(function (error) {
          if (error) reject(error);
          else resolve();
        });
      });
      request.session.user = publicUser(user);
      await new Promise(function (resolve, reject) {
        request.session.save(function (error) {
          if (error) reject(error);
          else resolve();
        });
      });

      response.json({ user: request.session.user });
    } catch (error) {
      next(error);
    }
  });

  router.get("/auth/me", requireAuth, function (request, response) {
    response.json({ user: request.authUser });
  });

  router.post("/auth/logout", requireAuth, function (request, response, next) {
    request.session.destroy(function (error) {
      if (error) {
        next(error);
        return;
      }
      response.clearCookie("mg.sid", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
      });
      response.status(204).end();
    });
  });

  router.post("/auth/password", requireAuth, async function (request, response, next) {
    try {
      const body = request.body && typeof request.body === "object" ? request.body : {};
      const oldPassword = typeof body.oldPassword === "string" ? body.oldPassword : "";
      const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
      if (newPassword.length < 12 || newPassword.length > 1024) {
        response.status(400).json({ error: "Le nouveau mot de passe doit contenir entre 12 et 1024 caractères." });
        return;
      }

      const result = await pool.query("SELECT password_hash FROM users WHERE id = $1 AND active = TRUE", [request.authUser.id]);
      if (!result.rows[0] || !(await bcrypt.compare(oldPassword, result.rows[0].password_hash))) {
        response.status(401).json({ error: "Ancien mot de passe incorrect." });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      await pool.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2",
        [passwordHash, request.authUser.id]
      );
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.get("/staff", requireAuth, requireAdmin, async function (_request, response, next) {
    try {
      const result = await pool.query(
        "SELECT id, login_id, role, display_name, job_title, active FROM users WHERE role = 'staff' ORDER BY display_name"
      );
      response.json({ staff: result.rows.map(function (user) {
        return Object.assign(publicUser(user), { active: user.active });
      }) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/staff", requireAuth, requireAdmin, async function (request, response, next) {
    try {
      const body = request.body && typeof request.body === "object" ? request.body : {};
      const loginId = typeof body.loginId === "string" ? body.loginId.trim().toLowerCase() : "";
      const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
      const jobTitle = typeof body.jobTitle === "string" ? body.jobTitle.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[a-z0-9._-]{3,64}$/.test(loginId) || !displayName || displayName.length > 120 ||
          !jobTitle || jobTitle.length > 120 || password.length < 12 || password.length > 1024) {
        response.status(400).json({
          error: "Identifiant valide, nom, poste et mot de passe d’au moins 12 caractères requis."
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const result = await pool.query(
        `INSERT INTO users (login_id, password_hash, role, display_name, job_title)
         VALUES ($1, $2, 'staff', $3, $4)
         RETURNING id, login_id, role, display_name, job_title, active`,
        [loginId, passwordHash, displayName, jobTitle]
      );
      response.status(201).json({ user: Object.assign(publicUser(result.rows[0]), { active: true }) });
    } catch (error) {
      sendDatabaseError(error, response, next);
    }
  });

  router.delete("/staff/:loginId", requireAuth, requireAdmin, async function (request, response, next) {
    try {
      const result = await pool.query(
        "UPDATE users SET active = FALSE WHERE login_id = $1 AND role = 'staff' AND active = TRUE",
        [request.params.loginId.toLowerCase()]
      );
      if (result.rowCount === 0) {
        response.status(404).json({ error: "Membre actif introuvable." });
        return;
      }
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  router.get("/attendance", requireAuth, async function (request, response, next) {
    try {
      const today = getBusinessDateTime(new Date(), businessTimeZone).date;
      const date = typeof request.query.date === "string" ? request.query.date : today;
      if (!isValidDate(date)) {
        response.status(400).json({ error: "Date invalide. Format attendu : AAAA-MM-JJ." });
        return;
      }

      const isAdmin = request.authUser.role === "admin";
      const result = await pool.query(
        `SELECT u.login_id AS "loginId", u.display_name AS "displayName",
                u.job_title AS "jobTitle", COALESCE(a.status, 'pending') AS status,
                ${localTimeColumn("a.arrival_at")} AS "arrivalTime",
                ${localTimeColumn("a.departure_at")} AS "departureTime"
         FROM users u
         LEFT JOIN attendance a ON a.user_id = u.id AND a.attendance_date = $2
         WHERE u.role = 'staff' AND u.active = TRUE
           AND ($3::boolean = TRUE OR u.id = $4)
         ORDER BY u.display_name`,
        [businessTimeZone, date, isAdmin, request.authUser.id]
      );
      response.json({ date, attendance: result.rows });
    } catch (error) {
      next(error);
    }
  });

  router.post("/attendance/arrival", requireAuth, async function (request, response, next) {
    try {
      if (request.authUser.role !== "staff") {
        response.status(403).json({ error: "Seul un membre peut signaler sa propre arrivée." });
        return;
      }

      const businessTime = getBusinessDateTime(new Date(), businessTimeZone);
      const status = isLateArrival(businessTime.time) ? "late" : "present";
      const result = await pool.query(
        `INSERT INTO attendance (user_id, attendance_date, status, arrival_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id, attendance_date) DO UPDATE
           SET status = EXCLUDED.status, arrival_at = EXCLUDED.arrival_at, updated_at = NOW()
           WHERE attendance.arrival_at IS NULL
         RETURNING status, ${localTimeColumn("arrival_at", "$4")} AS "arrivalTime"`,
        [request.authUser.id, businessTime.date, status, businessTimeZone]
      );
      if (!result.rows[0]) {
        response.status(409).json({ error: "Votre arrivée est déjà enregistrée." });
        return;
      }
      response.status(201).json({ attendance: result.rows[0] });
    } catch (error) {
      next(error);
    }
  });

  router.post("/attendance/departure", requireAuth, async function (request, response, next) {
    try {
      if (request.authUser.role !== "staff") {
        response.status(403).json({ error: "Seul un membre peut signaler son propre départ." });
        return;
      }

      const date = getBusinessDateTime(new Date(), businessTimeZone).date;
      const result = await pool.query(
        `UPDATE attendance SET departure_at = NOW(), updated_at = NOW()
         WHERE user_id = $1 AND attendance_date = $2
           AND arrival_at IS NOT NULL AND departure_at IS NULL
         RETURNING status, ${localTimeColumn("departure_at", "$3")} AS "departureTime"`,
        [request.authUser.id, date, businessTimeZone]
      );
      if (!result.rows[0]) {
        response.status(409).json({ error: "Aucune arrivée à compléter, ou départ déjà enregistré." });
        return;
      }
      response.json({ attendance: result.rows[0] });
    } catch (error) {
      next(error);
    }
  });

  router.post("/attendance/:loginId/absence", requireAuth, requireAdmin, async function (request, response, next) {
    try {
      const date = getBusinessDateTime(new Date(), businessTimeZone).date;
      const result = await pool.query(
        `INSERT INTO attendance (user_id, attendance_date, status)
         SELECT id, $2, 'absent' FROM users
         WHERE login_id = $1 AND role = 'staff' AND active = TRUE
         ON CONFLICT (user_id, attendance_date) DO UPDATE
           SET status = 'absent', updated_at = NOW()
           WHERE attendance.arrival_at IS NULL
         RETURNING status`,
        [request.params.loginId.toLowerCase(), date]
      );
      if (!result.rows[0]) {
        response.status(409).json({ error: "Membre introuvable ou arrivée déjà enregistrée." });
        return;
      }
      response.status(201).json({ status: "absent" });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
