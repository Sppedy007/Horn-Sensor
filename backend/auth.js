require("dotenv").config();
const jwt = require("jsonwebtoken");

const db = require("./db");
db.run(
  "INSERT OR IGNORE INTO settings VALUES ('signing-key',?)",
  require("node:crypto").randomBytes(48).toString("hex"),
);
const JWT_SECRET = db.get(
  "SELECT value FROM settings WHERE name='signing-key'",
).value;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

/**
 * Generate a signed JWT for a user.
 * @param {Object} payload - { userId, arduinoId }
 * @returns {string} token
 */
function generateToken(payload) {
  return jwt.sign(
    {
      userId: payload.userId,
      arduinoId: payload.arduinoId,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN },
  );
}

/**
 * Verify a JWT string.
 * @param {string} token
 * @returns {Object} decoded payload
 */
function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

/**
 * Express middleware to require a valid Bearer token.
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authorization token required" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

/**
 * Express middleware to ensure the authenticated token matches the requested :arduinoId param.
 */
function requireMatchingUser(req, res, next) {
  const requestedArduinoId = req.params.arduinoId;
  if (!req.user || req.user.arduinoId !== requestedArduinoId) {
    return res
      .status(403)
      .json({
        error:
          "Access forbidden: token does not match requested vehicle sensor",
      });
  }
  next();
}

module.exports = {
  JWT_SECRET,
  generateToken,
  verifyToken,
  requireAuth,
  requireMatchingUser,
};
