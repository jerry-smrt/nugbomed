import * as bitcoin from "bitcoinjs-lib";
import * as ecc from "tiny-secp256k1";
import { ECPairFactory } from "ecpair";
import { FAUCET_URL } from "./bitcoin.js";

bitcoin.initEccLib(ecc);
const ECPair = ECPairFactory(ecc);
const network = bitcoin.networks.testnet;

const keyPair = ECPair.makeRandom({ network });
const { address } = bitcoin.payments.p2wpkh({ pubkey: keyPair.publicKey, network });

console.log("Nouveau portefeuille Bitcoin testnet4 (usage démo uniquement) :\n");
console.log("Adresse :", address);
console.log("WIF     :", keyPair.toWIF());
console.log("\n1. Copiez la ligne suivante dans api/.env :");
console.log(`   BTC_WIF=${keyPair.toWIF()}`);
console.log(`2. Financez l'adresse ci-dessus via ${FAUCET_URL}`);
console.log("3. Cette clé ne doit JAMAIS être réutilisée sur le réseau Bitcoin principal.");
