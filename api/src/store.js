import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "./crypto.js";

// ---------------------------------------------------------------------------
// Persistance volontairement simple pour un prototype mono-utilisateur local :
// un fichier JSON plutôt qu'un vrai SGBD. Toute la logique de stockage passe
// par les fonctions ci-dessous — c'est le seul fichier à remplacer le jour où
// MediProof a besoin de PostgreSQL (ou autre) en production.
// ---------------------------------------------------------------------------

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "..", "data", "db.json");
const ADMIN_IDENTIFIANT = "haute-autorite";
const ADMIN_PASSWORD_DEMO = "M3diProof-2026";

function seed() {
  const { salt, hash } = hashPassword(ADMIN_PASSWORD_DEMO);
  return {
    citizens: [
      { npi: "1234567890", nom: "Akpé Agbossou", naissance: "12/04/1990", tel: "+229 97 00 11 22" },
      { npi: "9876543210", nom: "Fatou Idrissou", naissance: "03/09/1985", tel: "+229 96 33 44 55" },
      { npi: "4567891234", nom: "Comlan Dossou", naissance: "21/01/1978", tel: "+229 95 22 33 44" },
    ],
    doctors: [
      { id: "doc-1", code: "MED-2026-0091", nom: "Dr Akpovi", specialite: "Médecine générale", statut: "actif" },
      { id: "doc-2", code: "MED-2026-0144", nom: "Dr Houngbo", specialite: "Pédiatrie", statut: "actif" },
    ],
    records: [],
    auditLog: [],
    anchors: [],
    otps: {},
    admin: { identifiant: ADMIN_IDENTIFIANT, salt, hash },
  };
}

function ensureDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(seed(), null, 2));
  }
}

function readDB() {
  ensureDB();
  return JSON.parse(fs.readFileSync(DB_PATH, "utf-8"));
}

function writeDB(db) {
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// --- Citoyens (registre ANIP simulé) ---
export function findCitizen(npi) {
  return readDB().citizens.find((c) => c.npi === npi) || null;
}
export function addCitizen(citizen) {
  const db = readDB();
  if (db.citizens.some((c) => c.npi === citizen.npi)) return null;
  db.citizens.push(citizen);
  writeDB(db);
  return citizen;
}

// --- Médecins / accréditations ---
export function getDoctors() {
  return readDB().doctors;
}
export function findDoctorByCode(code) {
  return readDB().doctors.find((d) => d.code === code) || null;
}
export function addDoctor(doctor) {
  const db = readDB();
  db.doctors.push(doctor);
  writeDB(db);
  return doctor;
}
export function setDoctorStatus(id, statut) {
  const db = readDB();
  const doc = db.doctors.find((d) => d.id === id);
  if (!doc) return null;
  doc.statut = statut;
  writeDB(db);
  return doc;
}

// --- Dossiers médicaux / registre d'intégrité ---
export function getAllRecords() {
  return readDB().records;
}
export function getRecordsByNpi(npi) {
  return readDB().records.filter((r) => r.npi === npi);
}
export function getLastRecord() {
  const { records } = readDB();
  return records.length ? records[records.length - 1] : null;
}
export function addRecord(record) {
  const db = readDB();
  db.records.push(record);
  writeDB(db);
  return record;
}
export function findRecordByHash(hash) {
  const { records } = readDB();
  const index = records.findIndex((r) => r.hash === hash);
  return { record: index >= 0 ? records[index] : null, previous: index > 0 ? records[index - 1] : null };
}

// --- Ancrages Bitcoin (lots de dossiers regroupés dans un arbre de Merkle) ---
export function getUnanchoredRecords() {
  return readDB().records.filter((r) => !r.anchorId);
}
export function saveAnchor(anchor) {
  const db = readDB();
  db.anchors.push({ ...anchor, createdAt: new Date().toISOString() });
  writeDB(db);
}
export function attachProofToRecord(hash, anchorId, merkleProof) {
  const db = readDB();
  const record = db.records.find((r) => r.hash === hash);
  if (!record) return;
  record.anchorId = anchorId;
  record.merkleProof = merkleProof;
  writeDB(db);
}
export function getAnchor(id) {
  return readDB().anchors.find((a) => a.id === id) || null;
}
export function getAnchors() {
  return readDB().anchors;
}

// --- Journal d'audit ---
export function getAuditLog() {
  return readDB().auditLog;
}
export function addAuditEntry(entry) {
  const db = readDB();
  db.auditLog.unshift(entry);
  writeDB(db);
}

// --- Codes de vérification citoyen (OTP démo, jamais envoyés par SMS ici) ---
export function setOtp(npi, code, ttlMs = 5 * 60 * 1000) {
  const db = readDB();
  db.otps[npi] = { code, expiresAt: Date.now() + ttlMs };
  writeDB(db);
}
export function consumeOtp(npi, code) {
  const db = readDB();
  const entry = db.otps[npi];
  const valid = Boolean(entry && entry.code === code && Date.now() < entry.expiresAt);
  if (valid) {
    delete db.otps[npi];
    writeDB(db);
  }
  return valid;
}

// --- Haute Autorité (compte unique, mot de passe haché — jamais en clair) ---
export function getAdmin() {
  return readDB().admin;
}
