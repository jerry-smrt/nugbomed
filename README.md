# MediProof — démo locale (frontend + backend + ancrage Bitcoin testnet4)

Trois parties :
- racine `/` : frontend Vite + React + Tailwind v4
- `api/` : backend Express, persistance dans un fichier JSON
- l'ancrage : de vraies transactions Bitcoin **testnet4** (pas mainnet, pas de
  simulation) via le portefeuille configuré dans `api/.env`

## Lancer en local (deux terminaux)

Terminal 1 — l'API :
```
cd api
npm install
npm run wallet        # génère une adresse + clé testnet4, à coller dans .env
cp .env.example .env  # puis collez la ligne BTC_WIF affichée par npm run wallet
npm run dev
```

Terminal 2 — le frontend :
```
npm install
npm run dev
```

Ouvrez l'URL affichée par le terminal 2 (en général http://localhost:5173).

> Les connexions ont besoin de l'API sur le port 3001. Sans elle, l'interface
> affiche « API injoignable » (le frontend seul ne peut pas authentifier).

## Déployer la démo en ligne (Vercel + API séparée)

Le frontend est un site statique Vite : **il ne contient pas le backend**. Une
fois déployé sur Vercel sans configuration, il appelle `localhost:3001`, donc
la machine du visiteur — d'où l'échec des connexions en ligne.

1. Déployez le dossier `api/` sur un hébergeur Node (Render, Railway, Fly.io…) :
   - build : `cd api && npm ci`
   - start : `cd api && npm start`
   - variables : `JWT_SECRET` (valeur aléatoire), `BTC_WIF` (seulement pour l'ancrage)
2. Sur Vercel, ajoutez la variable d'environnement :
   `VITE_API_URL = https://votre-api.exemple.com/api`
3. Redéployez le frontend (Vite injecte la variable au build).

En local, laissez `VITE_API_URL` vide pour garder `http://localhost:3001/api`.

## Financer le portefeuille testnet4

`npm run wallet` affiche une adresse `tb1...`. Envoyez-lui des sats de test
via https://mempool.space/testnet4/faucet (gratuit, aucune valeur réelle).
Le solde apparaît dans l'onglet Haute Autorité → Ancrage Bitcoin testnet4.

## Comment fonctionne l'ancrage

1. Chaque dossier signé garde son hash local (SHA-256, chaîné au précédent) —
   inchangé par rapport à la version précédente.
2. Depuis le tableau de bord Haute Autorité, le bouton "Ancrer les dossiers en
   attente" regroupe tous les dossiers non encore ancrés dans un arbre de
   Merkle, puis construit, signe et diffuse une vraie transaction testnet4
   dont la sortie `OP_RETURN` contient la racine de cet arbre.
3. `Vérifier l'intégrité` (côté citoyen ou médecin) recalcule le hash local,
   reconstruit la racine à partir de la preuve de Merkle du dossier, **puis
   relit la vraie transaction sur l'explorateur** et compare son `OP_RETURN`
   à la racine attendue. Les trois doivent correspondre pour que le dossier
   soit dit intègre.

## Ce qui a été testé, et ce qui ne pouvait pas l'être

L'environnement qui a servi à écrire ce projet n'a pas accès à
`mempool.space` (liste blanche réseau restreinte). Ont donc été vérifiés
séparément et hors-ligne, avant intégration :
- l'arbre de Merkle et ses preuves (construction + vérification, y compris
  falsification délibérée rejetée), sur plusieurs tailles de lot ;
- la construction et la signature d'une transaction PSBT avec sortie
  `OP_RETURN`, décodée pour confirmer que les données injectées et relues
  sont identiques ;
- le comportement du serveur quand l'appel réseau échoue (erreur propre,
  pas de crash) — c'est d'ailleurs ce qui s'est passé à chaque tentative de
  broadcast depuis cet environnement.

Ce qui n'a **pas** pu être testé de bout en bout ici : le premier vrai
broadcast vers testnet4 et sa confirmation. Ça devrait fonctionner depuis
votre machine (réseau non restreint) en suivant les étapes ci-dessus — mais
c'est la première fois que ce chemin s'exécute réellement.

## Identifiants de démonstration

- NPI citoyen : **1234567890** (Akpé Agbossou) — 10 chiffres, puis le code OTP affiché à l'écran
- Autres NPI de test : 9876543210 (Fatou Idrissou), 4567891234 (Comlan Dossou)
- Code médecin : MED-2026-0091
- Autorité : haute-autorite / M3diProof-2026

> Le NPI fait exactement **10 chiffres** (regex `^\d{10}$` côté API). Un NPI à 13 chiffres renvoie « Cette personne n'existe pas ».

## Mode démo sans ancrage

Sans `BTC_WIF` configurée côté API, l'application reste pleinement utilisable
(connexion, rôles, signature, hachage, vérification locale). L'interface indique
simplement « Ancrage Bitcoin désactivé sur cette démo » et les dossiers restent
non inscrits sur la blockchain. Pour activer l'ancrage, voir la section
« Déployer la démo en ligne » et renseigner `BTC_WIF` (+ `ESPLORA_BASE`).

## Sécurité — à ne pas oublier

- La clé `BTC_WIF` générée par `npm run wallet` est **testnet4 uniquement**.
  Ne jamais envoyer de vrais fonds à cette adresse ni réutiliser cette clé
  sur le réseau Bitcoin principal.
- Un citoyen ne peut lire que son propre NPI (imposé par le token, pas par
  ce qu'il met dans l'URL) ; les mots de passe sont hachés avec scrypt.
- Le fichier `api/data/db.json` reste la source de vérité *locale* : Bitcoin
  ne protège que contre une falsification indétectée, il ne remplace pas un
  contrôle d'accès au serveur lui-même.

## Remettre à zéro les données

Supprimer `api/data/db.json` et relancer l'API.

## Aller plus loin

`api/src/store.js` concentre la persistance, `api/src/bitcoin.js` l'intégration
Bitcoin (portefeuille, PSBT, appels Esplora), `api/src/merkle.js` l'arbre de
Merkle. Passer à un vrai SGBD ou à un autre explorateur/testnet ne touche
qu'un seul fichier à chaque fois.
