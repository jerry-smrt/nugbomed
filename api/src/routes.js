import { Router } from "express";
import { signToken, requireRole } from "./auth.js";
import { sha256Hex, buildPayload, GENESIS_HASH, verifyPassword } from "./crypto.js";
import { buildMerkleTree, getMerkleProof, verifyMerkleProof } from "./merkle.js";
import {
  getAddress,
  getUtxos,
  anchorMerkleRoot,
  getTxStatus,
  getTxOpReturnHex,
  expectedOpReturnHex,
  explorerTxUrl,
  FAUCET_URL,
} from "./bitcoin.js";
import {
  findCitizen,
  addCitizen,
  getDoctors,
  findDoctorByCode,
  addDoctor,
  setDoctorStatus,
  getAllRecords,
  getRecordsByNpi,
  getLastRecord,
  addRecord,
  findRecordByHash,
  getAuditLog,
  addAuditEntry,
  setOtp,
  consumeOtp,
  getAdmin,
  getUnanchoredRecords,
  saveAnchor,
  attachProofToRecord,
  getAnchor,
  getAnchors,
} from "./store.js";

const router = Router();
const NPI_RE = /^\d{10}$/;

// L'ancrage Bitcoin n'est possible que si un portefeuille testnet4 est configuré.
// Sans BTC_WIF, la démo reste pleinement utilisable (signature, hash, rôles),
// seuls les ancrages sont désactivés.
function anchoringEnabled() {
  return Boolean(process.env.BTC_WIF);
}

function genAccreditationCode() {
  const n = Math.floor(Math.random() * 9000) + 1000;
  return `MED-2026-${n}`;
}

async function anchorSingleRecord(record) {
  const { root, levels } = buildMerkleTree([record.hash]);
  const result = await anchorMerkleRoot(root);
  const anchorId = `anchor-${Date.now()}`;
  saveAnchor({ id: anchorId, merkleRoot: root, txid: result.txid, feeRate: result.feeRate, fee: result.fee, recordCount: 1 });
  attachProofToRecord(record.hash, anchorId, getMerkleProof(levels, 0));
  addAuditEntry({ action: "Ancrage Bitcoin testnet4", cible: `Dossier ${record.npi} — tx ${result.txid}`, date: new Date().toLocaleString("fr-FR") });
  return { anchorId, merkleRoot: root, txid: result.txid, recordCount: 1, explorerUrl: explorerTxUrl(result.txid) };
}

// ---------------------------------------------------------------------------
// Authentification — un token par rôle, jamais d'accès croisé entre rôles.
// ---------------------------------------------------------------------------

router.post("/auth/medecin", (req, res) => {
  const { code } = req.body || {};
  const doctor = findDoctorByCode((code || "").trim());
  if (!doctor) return res.status(401).json({ error: "Code d'accréditation introuvable." });
  if (doctor.statut !== "actif") return res.status(401).json({ error: "Ce code d'accréditation a été révoqué." });
  const token = signToken({ role: "medecin", doctorId: doctor.id, nom: doctor.nom, specialite: doctor.specialite });
  res.json({ token, doctor });
});

router.post("/auth/citoyen/otp", (req, res) => {
  const npi = ((req.body || {}).npi || "").trim();
  const citizen = findCitizen(npi);
  if (!citizen) return res.status(404).json({ error: "Cette personne n'existe pas dans la base de données." });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  setOtp(npi, code);
  // Démo uniquement : aucune passerelle SMS réelle, donc le code est renvoyé
  // tel quel pour pouvoir tester. À retirer dès qu'un vrai envoi SMS existe.
  res.json({ sent: true, demoCode: code });
});

router.post("/auth/citoyen/verify", (req, res) => {
  const { npi, code } = req.body || {};
  const trimmedNpi = (npi || "").trim();
  if (!consumeOtp(trimmedNpi, (code || "").trim())) {
    return res.status(401).json({ error: "Code de vérification incorrect ou expiré." });
  }
  const citizen = findCitizen(trimmedNpi);
  const token = signToken({ role: "citoyen", npi: trimmedNpi });
  res.json({ token, citizen });
});

router.post("/auth/autorite", (req, res) => {
  const { identifiant, motDePasse } = req.body || {};
  const admin = getAdmin();
  const ok = admin && (identifiant || "").trim() === admin.identifiant && verifyPassword(motDePasse || "", admin.salt, admin.hash);
  if (!ok) return res.status(401).json({ error: "Identifiants incorrects." });
  const token = signToken({ role: "autorite" });
  res.json({ token });
});

// ---------------------------------------------------------------------------
// Citoyens — consultable par un médecin authentifié uniquement.
// ---------------------------------------------------------------------------

router.get("/citizens/:npi", requireRole("medecin"), (req, res) => {
  const citizen = findCitizen(req.params.npi);
  if (!citizen) return res.status(404).json({ error: "Cette personne n'existe pas dans la base de données." });
  res.json(citizen);
});

router.post("/citizens", requireRole("medecin"), (req, res) => {
  const { npi, nom, naissance, tel } = req.body || {};
  if (!NPI_RE.test(npi || "")) return res.status(400).json({ error: "Le NPI doit comporter exactement 10 chiffres." });
  if (!nom?.trim() || !naissance?.trim()) return res.status(400).json({ error: "Nom et date de naissance requis." });
  const citizen = addCitizen({ npi, nom: nom.trim(), naissance: naissance.trim(), tel: (tel || "").trim() });
  if (!citizen) return res.status(409).json({ error: "Ce NPI existe déjà dans le registre." });
  res.status(201).json(citizen);
});

// ---------------------------------------------------------------------------
// Médecins / accréditations — réservé à la Haute Autorité.
// ---------------------------------------------------------------------------

router.get("/doctors", requireRole("autorite"), (_req, res) => {
  res.json(getDoctors());
});

router.post("/doctors", requireRole("autorite"), (req, res) => {
  const { nom, specialite } = req.body || {};
  if (!nom?.trim() || !specialite?.trim()) return res.status(400).json({ error: "Nom et spécialité requis." });
  const doctor = addDoctor({ id: `doc-${Date.now()}`, code: genAccreditationCode(), nom: nom.trim(), specialite: specialite.trim(), statut: "actif" });
  addAuditEntry({ action: "Octroi d'accréditation", cible: doctor.nom, date: new Date().toLocaleString("fr-FR") });
  res.status(201).json(doctor);
});

router.patch("/doctors/:id/status", requireRole("autorite"), (req, res) => {
  const doctors = getDoctors();
  const current = doctors.find((d) => d.id === req.params.id);
  if (!current) return res.status(404).json({ error: "Médecin introuvable." });
  const nouveauStatut = current.statut === "actif" ? "révoqué" : "actif";
  const updated = setDoctorStatus(req.params.id, nouveauStatut);
  addAuditEntry({ action: nouveauStatut === "révoqué" ? "Révocation" : "Réactivation", cible: updated.nom, date: new Date().toLocaleString("fr-FR") });
  res.json(updated);
});

// ---------------------------------------------------------------------------
// Dossiers médicaux — un citoyen ne peut jamais lire que son propre NPI,
// quoi qu'il mette dans la query string : l'identité vient du token, pas
// de la requête.
// ---------------------------------------------------------------------------

router.get("/records", requireRole("medecin", "citoyen"), (req, res) => {
  const npi = req.auth.role === "citoyen" ? req.auth.npi : (req.query.npi || "").trim();
  if (!NPI_RE.test(npi)) return res.status(400).json({ error: "NPI invalide." });
  const numbered = getAllRecords().map((r, i) => ({ ...r, entryNumber: i + 1, anchored: Boolean(r.anchorId) }));
  res.json(numbered.filter((r) => r.npi === npi));
});

router.post("/records", requireRole("medecin"), async (req, res) => {
  const { npi, fields } = req.body || {};
  if (!NPI_RE.test(npi || "")) return res.status(400).json({ error: "NPI invalide." });
  const citizen = findCitizen(npi);
  if (!citizen) return res.status(404).json({ error: "Cette personne n'existe pas dans la base de données." });
  if (!fields?.groupeSanguin || !fields?.rhesus || !fields?.observations?.trim()) {
    return res.status(400).json({ error: "Groupe sanguin, Rhésus et observations sont obligatoires." });
  }
  const last = getLastRecord();
  const previousHash = last ? last.hash : GENESIS_HASH;
  const timestamp = new Date().toISOString();
  const hash = sha256Hex(buildPayload({ previousHash, doctorId: req.auth.doctorId, npi, fields, timestamp }));
  const record = {
    id: `${npi}-${timestamp}`,
    npi,
    doctorId: req.auth.doctorId,
    doctorNom: req.auth.nom,
    timestamp,
    groupeSanguin: fields.groupeSanguin,
    rhesus: fields.rhesus,
    observations: fields.observations,
    allergies: fields.allergies || "",
    antecedents: fields.antecedents || "",
    prescription: fields.prescription || "",
    hash,
    previousHash,
    anchorId: null,
  };
  addRecord(record);
  let anchorResult = null;
  let anchorError = null;
  if (anchoringEnabled()) {
    try {
      anchorResult = await anchorSingleRecord(record);
      record.anchorId = anchorResult.anchorId;
    } catch (e) {
      anchorError = e.message;
    }
  }
  addAuditEntry({ action: "Création de dossier médical", cible: `${citizen.nom} — NPI ${npi}`, date: new Date().toLocaleString("fr-FR") });
  res.status(201).json({
    ...record,
    anchored: Boolean(anchorResult),
    anchoringEnabled: anchoringEnabled(),
    anchorId: anchorResult?.anchorId || null,
    txid: anchorResult?.txid || null,
    explorerUrl: anchorResult?.explorerUrl || null,
    anchorError,
  });
});

router.get("/records/:hash/verify", requireRole("medecin", "citoyen"), async (req, res) => {
  const { record, previous } = findRecordByHash(req.params.hash);
  if (!record) return res.status(404).json({ error: "Entrée introuvable dans le registre d'intégrité." });
  if (req.auth.role === "citoyen" && record.npi !== req.auth.npi) {
    return res.status(403).json({ error: "Ce dossier n'appartient pas à votre carnet." });
  }

  const previousHash = previous ? previous.hash : GENESIS_HASH;
  const recomputed = sha256Hex(buildPayload({ previousHash, doctorId: record.doctorId, npi: record.npi, fields: record, timestamp: record.timestamp }));
  const hashOk = recomputed === record.hash;

  if (!record.anchorId) {
    return res.json({ hashOk, anchored: false, valid: hashOk });
  }

  const anchor = getAnchor(record.anchorId);
  const merkleOk = verifyMerkleProof(record.hash, record.merkleProof, anchor.merkleRoot);

  let bitcoinOk = false;
  let confirmed = false;
  let blockHeight = null;
  let checkError = null;
  try {
    const [opReturnHex, status] = await Promise.all([getTxOpReturnHex(anchor.txid), getTxStatus(anchor.txid)]);
    bitcoinOk = opReturnHex === expectedOpReturnHex(anchor.merkleRoot);
    confirmed = Boolean(status.confirmed);
    blockHeight = status.block_height || null;
  } catch (e) {
    checkError = e.message;
  }

  res.json({
    hashOk,
    anchored: true,
    merkleOk,
    bitcoinOk,
    confirmed,
    blockHeight,
    txid: anchor.txid,
    explorerUrl: explorerTxUrl(anchor.txid),
    valid: hashOk && merkleOk && bitcoinOk,
    checkError,
  });
});

// ---------------------------------------------------------------------------
// Ancrage Bitcoin testnet4 — un lot de dossiers non encore ancrés est regroupé
// dans un arbre de Merkle ; seule la racine part sur la vraie chaîne, dans
// une transaction OP_RETURN. Réservé à la Haute Autorité (c'est son
// portefeuille qui paie les frais).
// ---------------------------------------------------------------------------

router.get("/anchor/wallet", requireRole("autorite"), async (_req, res) => {
  if (!anchoringEnabled()) {
    return res.json({ disabled: true, address: null, balance: 0, utxoCount: 0, faucetUrl: FAUCET_URL });
  }
  try {
    const address = getAddress();
    const utxos = await getUtxos(address);
    const balance = utxos.reduce((sum, u) => sum + u.value, 0);
    res.json({ address, balance, utxoCount: utxos.length, faucetUrl: FAUCET_URL });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

router.get("/anchor/summary", requireRole("autorite"), (_req, res) => {
  res.json({ pendingCount: getUnanchoredRecords().length, anchors: getAnchors() });
});

router.post("/anchor/run", requireRole("autorite"), async (_req, res) => {
  if (!anchoringEnabled()) {
    return res.status(400).json({ error: "Ancrage Bitcoin désactivé sur cette démo (BTC_WIF non configuré)." });
  }
  const pending = getUnanchoredRecords();
  if (pending.length === 0) return res.status(400).json({ error: "Aucun dossier en attente d'ancrage." });

  const { root, levels } = buildMerkleTree(pending.map((r) => r.hash));

  let result;
  try {
    result = await anchorMerkleRoot(root);
  } catch (e) {
    return res.status(502).json({ error: `Échec de l'ancrage Bitcoin : ${e.message}` });
  }

  const anchorId = `anchor-${Date.now()}`;
  saveAnchor({ id: anchorId, merkleRoot: root, txid: result.txid, feeRate: result.feeRate, fee: result.fee, recordCount: pending.length });
  pending.forEach((r, i) => attachProofToRecord(r.hash, anchorId, getMerkleProof(levels, i)));
  addAuditEntry({ action: "Ancrage Bitcoin testnet4", cible: `${pending.length} dossier(s) — tx ${result.txid}`, date: new Date().toLocaleString("fr-FR") });

  res.status(201).json({ anchorId, merkleRoot: root, txid: result.txid, recordCount: pending.length, explorerUrl: explorerTxUrl(result.txid) });
});

router.get("/anchor/:id/status", requireRole("medecin", "citoyen", "autorite"), async (req, res) => {
  const anchor = getAnchor(req.params.id);
  if (!anchor) return res.status(404).json({ error: "Ancrage introuvable." });
  try {
    const status = await getTxStatus(anchor.txid);
    res.json({ ...anchor, confirmed: Boolean(status.confirmed), blockHeight: status.block_height || null, explorerUrl: explorerTxUrl(anchor.txid) });
  } catch (e) {
    res.status(502).json({ error: `Impossible de joindre l'explorateur testnet4 : ${e.message}` });
  }
});

// ---------------------------------------------------------------------------
// Journal d'audit — Haute Autorité uniquement.
// ---------------------------------------------------------------------------

router.get("/audit-log", requireRole("autorite"), (_req, res) => {
  res.json(getAuditLog());
});

export default router;
