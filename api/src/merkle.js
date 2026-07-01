import crypto from "node:crypto";

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest();
}

// Combine deux nœuds en leur parent, à la façon de l'arbre de Merkle des
// transactions Bitcoin : sha256(gauche || droite). Duplication du dernier
// nœud quand un niveau a un nombre impair d'éléments (même convention que
// Bitcoin pour les blocs).
function combine(left, right) {
  return sha256(Buffer.concat([left, right]));
}

export function buildMerkleTree(hexLeaves) {
  if (hexLeaves.length === 0) throw new Error("Impossible de construire un arbre de Merkle sans feuilles.");
  let level = hexLeaves.map((h) => Buffer.from(h, "hex"));
  const levels = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : level[i];
      next.push(combine(left, right));
    }
    levels.push(next);
    level = next;
  }
  return { root: level[0].toString("hex"), levels };
}

// Preuve de Merkle pour la feuille à `leafIndex` : liste de { hash, position },
// position indiquant où se trouve le frère (sibling) par rapport au nœud courant.
export function getMerkleProof(levels, leafIndex) {
  const proof = [];
  let index = leafIndex;
  for (let depth = 0; depth < levels.length - 1; depth++) {
    const level = levels[depth];
    const isRightNode = index % 2 === 1;
    const siblingIndex = isRightNode ? index - 1 : index + 1;
    const sibling = siblingIndex < level.length ? level[siblingIndex] : level[index];
    proof.push({ hash: sibling.toString("hex"), position: isRightNode ? "left" : "right" });
    index = Math.floor(index / 2);
  }
  return proof;
}

export function verifyMerkleProof(leafHex, proof, expectedRootHex) {
  let node = Buffer.from(leafHex, "hex");
  for (const step of proof) {
    const sibling = Buffer.from(step.hash, "hex");
    node = step.position === "left" ? combine(sibling, node) : combine(node, sibling);
  }
  return node.toString("hex") === expectedRootHex;
}
