import crypto from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

export function sha256Hex(message) {
  return crypto.createHash("sha256").update(message).digest("hex");
}

export function genTxid() {
  return "tx_" + crypto.randomBytes(8).toString("hex");
}

export function buildPayload({ previousHash, doctorId, npi, fields, timestamp }) {
  return JSON.stringify({
    previousHash,
    doctorId,
    npi,
    groupeSanguin: fields.groupeSanguin,
    rhesus: fields.rhesus,
    observations: fields.observations,
    allergies: fields.allergies,
    antecedents: fields.antecedents,
    prescription: fields.prescription,
    timestamp,
  });
}

// Mot de passe haché avec scrypt (intégré à Node, aucune dépendance native) —
// jamais stocké ni comparé en clair, contrairement aux "identifiants fixes en
// dur" du cahier des charges initial.
export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(password, salt, hash) {
  const candidate = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(hash, "hex"));
}
