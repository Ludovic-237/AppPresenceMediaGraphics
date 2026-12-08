export function requireAuth(request, response, next) {
  if (!request.session || !request.session.user) {
    response.status(401).json({ error: "Connexion requise." });
    return;
  }

  request.authUser = request.session.user;
  next();
}

export function requireAdmin(request, response, next) {
  if (!request.authUser || request.authUser.role !== "admin") {
    response.status(403).json({ error: "Accès réservé à l’administrateur." });
    return;
  }

  next();
}
