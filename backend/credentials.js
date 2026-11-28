const {
  randomBytes,
  createHash,
  scrypt,
  timingSafeEqual,
} = require("node:crypto");
const { promisify } = require("node:util");
const derive = promisify(scrypt);
const db = require("./db");

const digest = (value) => createHash("sha256").update(value).digest("hex");
function matches(value, hashed) {
  return (
    typeof value === "string" &&
    Boolean(hashed) &&
    timingSafeEqual(
      Buffer.from(digest(value), "hex"),
      Buffer.from(hashed, "hex"),
    )
  );
}
function provision(id) {
  const deviceKey = randomBytes(32).toString("base64url");
  const pairingCode = randomBytes(18).toString("base64url");
  db.run(
    "INSERT INTO devices (id,device_hash,pairing_hash) VALUES (?,?,?)",
    id,
    digest(deviceKey),
    digest(pairingCode),
  );
  return { deviceKey, pairingCode };
}
async function passwordHash(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 32);
  return salt + "." + key.toString("hex");
}
async function verifyPassword(password, stored) {
  const [salt, hex] = stored.split(".");
  const key = await derive(password, salt, 32);
  return timingSafeEqual(key, Buffer.from(hex, "hex"));
}
module.exports = { matches, provision, passwordHash, verifyPassword };
