import jwt from "jsonwebtoken";

const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";

export function signToken(payload) {
  return jwt.sign(payload, SECRET, { expiresIn: "8h" });
}

// Vérifie un Bearer token et exige que son rôle figure dans la liste autorisée.
// req.auth contient ensuite le contenu du token (role, npi ou doctorId selon le cas).
export function requireRole(...roles) {
  return (req, res, next) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Authentification requise." });
    try {
      const payload = jwt.verify(token, SECRET);
      if (!roles.includes(payload.role)) return res.status(403).json({ error: "Rôle non autorisé pour cette action." });
      req.auth = payload;
      next();
    } catch {
      return res.status(401).json({ error: "Session invalide ou expirée." });
    }
  };
}
