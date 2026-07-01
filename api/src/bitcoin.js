import * as bitcoin from "bitcoinjs-lib";
import * as ecc from "tiny-secp256k1";
import { ECPairFactory } from "ecpair";

bitcoin.initEccLib(ecc);
const ECPair = ECPairFactory(ecc);

// ---------------------------------------------------------------------------
// Bitcoin testnet4 — API fournie par Maestro (infrastructure différente de
// mempool.space, utile si ce dernier est bloqué par un antivirus/pare-feu
// côté client). Compatible Esplora/Blockstream, clé API gratuite sur
// https://dashboard.gomaestro.org/signup. Base vérifiée le 01/07/2026 sur
// https://docs.gomaestro.org/bitcoin/tutorials-and-guides/mempool-space-migration-guide
// Impossible de tester le broadcast réel depuis le bac à sable qui a servi à
// écrire ce fichier (domaine hors liste blanche) : la construction/signature
// de transaction et l'injection de l'en-tête api-key ont été vérifiées
// hors-ligne (UTXO simulé, petit serveur HTTP local). Le premier vrai
// aller-retour vers Maestro se fera depuis votre machine.
// ---------------------------------------------------------------------------
const NETWORK = bitcoin.networks.testnet; // mêmes règles d'adressage que testnet3
const ESPLORA_BASE = process.env.ESPLORA_BASE || "https://xbt-testnet.gomaestro-api.org/v0/esplora";
const MAESTRO_API_KEY = process.env.MAESTRO_API_KEY || "";
const EXPLORER_BASE = "https://mempool.space/testnet4"; // uniquement pour le lien "voir sur l'explorateur", pas d'appel API
export const FAUCET_URL = "https://coinfaucet.eu/en/btc-testnet4/";
const OP_RETURN_TAG = "MDPF1"; // identifie nos ancrages parmi toutes les tx testnet4
const ESTIMATED_VBYTES = 150; // 1 entrée P2WPKH + 1 sortie OP_RETURN + 1 sortie de monnaie

function getKeyPair() {
  const wif = process.env.BTC_WIF;
  if (!wif) {
    throw new Error("BTC_WIF manquant dans .env — lancez `npm run wallet` pour en générer un.");
  }
  return ECPair.fromWIF(wif, NETWORK);
}

export function getAddress() {
  const keyPair = getKeyPair();
  const { address } = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: NETWORK });
  return address;
}

export function explorerTxUrl(txid) {
  return `${EXPLORER_BASE}/tx/${txid}`;
}

async function esplora(path, options = {}) {
  const url = `${ESPLORA_BASE}${path}`;
  const headers = { ...(options.headers || {}) };
  if (MAESTRO_API_KEY) headers["api-key"] = MAESTRO_API_KEY;
  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (e) {
    const cause = e.cause ? ` — cause : ${e.cause.code || e.cause.message || e.cause}` : "";
    throw new Error(`Impossible de joindre ${url} (${e.message}${cause}). Vérifiez votre connexion réseau.`);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`Esplora ${path} → HTTP ${res.status} : ${text.slice(0, 200)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text; // le broadcast et /hex renvoient du texte brut, pas du JSON
  }
}

export async function getUtxos(address) {
  return esplora(`/address/${address}/utxo`);
}

async function getFeeRate() {
  try {
    const fees = await esplora("/v1/fees/recommended");
    return fees.halfHourFee || 5;
  } catch {
    return 5; // repli raisonnable (voir contexte sat/vB 2025-2026 dans la conversation)
  }
}

async function broadcast(txHex) {
  return esplora("/tx", { method: "POST", body: txHex });
}

export async function getTxStatus(txid) {
  return esplora(`/tx/${txid}/status`);
}

// Relit la transaction réelle depuis l'explorateur et extrait les octets bruts
// de sa sortie OP_RETURN (sans l'opcode ni l'octet de longueur), pour les
// comparer à ce qu'on attend d'avoir ancré.
export async function getTxOpReturnHex(txid) {
  const tx = await esplora(`/tx/${txid}`);
  const output = tx.vout.find((o) => o.scriptpubkey_type === "op_return");
  if (!output) return null;
  return output.scriptpubkey.slice(4); // retire 2 octets (OP_RETURN + longueur) = 4 caractères hex
}

export function expectedOpReturnHex(merkleRootHex) {
  return Buffer.concat([Buffer.from(OP_RETURN_TAG, "utf8"), Buffer.from(merkleRootHex, "hex")]).toString("hex");
}

// Construit, signe et diffuse une transaction ancrant `merkleRootHex` (32
// octets) dans une sortie OP_RETURN taguée MDPF1. Renvoie { txid, feeRate, fee }.
export async function anchorMerkleRoot(merkleRootHex) {
  const keyPair = getKeyPair();
  const address = getAddress();
  const outputScript = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network: NETWORK }).output;

  const utxos = await getUtxos(address);
  if (!utxos.length) {
    throw new Error(`Aucun UTXO sur ${address}. Financez cette adresse via ${FAUCET_URL} puis réessayez.`);
  }
  const utxo = [...utxos].sort((a, b) => b.value - a.value)[0];

  const feeRate = await getFeeRate();
  const fee = Math.ceil(feeRate * ESTIMATED_VBYTES);
  if (utxo.value <= fee) {
    throw new Error(`UTXO de ${utxo.value} sats insuffisant pour couvrir des frais estimés à ${fee} sats.`);
  }

  const opReturnData = Buffer.from(expectedOpReturnHex(merkleRootHex), "hex");

  const psbt = new bitcoin.Psbt({ network: NETWORK });
  psbt.addInput({
    hash: utxo.txid,
    index: utxo.vout,
    witnessUtxo: { script: outputScript, value: BigInt(utxo.value) },
  });
  psbt.addOutput({ script: bitcoin.payments.embed({ data: [opReturnData] }).output, value: 0n });
  psbt.addOutput({ address, value: BigInt(utxo.value - fee) });
  psbt.signInput(0, keyPair);
  psbt.finalizeAllInputs();

  const txHex = psbt.extractTransaction().toHex();
  const txid = await broadcast(txHex);
  return { txid, feeRate, fee };
}
