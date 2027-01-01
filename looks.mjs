import { t } from "./i18n.mjs";
export const ID = "sa-token-looks";
export const LOOKS = [
  { key: "casual", get title() { return t("casual"); }, icon: "icons/equipment/chest/shirt-collared-green.webp" },
  { key: "armor", get title() { return t("armor"); }, icon: "icons/equipment/chest/breastplate-banded-steel-gold.webp" },
  { key: "armed", get title() { return t("armed"); }, icon: "icons/weapons/swords/greatsword-guard-gold.webp" }
];
export const SCOPES = {
  get selected() { return t("selected"); },
  get party() { return t("party"); }
};

export function transformedActor(actor) {
  return actor?.isPolymorphed === true || actor?.flags?.dnd5e?.isPolymorphed === true;
}

// Linked tokens change actor. Unlinked tokens receive a saved delta before the
// synthetic actor changes. Leave all snapshots and restoration to D&D5e.
export function transformed(doc) {
  const flags = doc?.flags?.dnd5e;
  return flags?.isPolymorphed === true || flags?.previousActorData != null ||
    transformedActor(doc?.actor) || transformedActor(doc?.baseActor);
}

// For an explicit ring subject, the base texture may be a separate portrait.
export function imageField(doc) {
  return doc.ring?.enabled && doc._source?.ring?.subject?.texture
    ? "ring.subject.texture" : "texture.src";
}

export function currentImage(doc) {
  // During a texture transition Foundry temporarily puts the previous frame
  // back into the prepared document. Read the committed path, never that frame.
  return imageField(doc) === "texture.src"
    ? doc._source?.texture?.src ?? doc.texture?.src
    : doc._source.ring.subject.texture;
}

export function profile(doc) {
  return doc.baseActor?.getFlag(ID, "looks");
}

// Keep one choice per placed token. The key only disambiguates matching art:
// an external image change must take precedence over a stale choice.
export function activeLook(doc) {
  const config = profile(doc);
  if (!config || transformed(doc)) return null;
  const image = currentImage(doc);
  if (!image) return null;
  const saved = doc._source?.flags?.[ID]?.activeLook ?? doc.flags?.[ID]?.activeLook;
  const matches = LOOKS.filter(look => config[look.key] === image);
  return matches.find(look => look.key === saved)?.key ?? matches[0]?.key ?? null;
}

export function usablePath(path) {
  if (typeof path !== "string" || !path.trim()) return false;
  try {
    const url = new URL(path, "https://foundry.invalid/");
    return ["https:", "http:"].includes(url.protocol);
  } catch {
    return false;
  }
}

export function targets(board, scope) {
  if (!board?.ready || !board.scene) return [];
  if (scope === "party") {
    return board.scene.tokens.filter(doc => profile(doc)?.party === true);
  }
  if (scope === "selected") {
    return board.tokens.controlled.map(t => t.document)
      .filter(doc => board.scene.tokens.get(doc.id) === doc);
  }
  return [];
}

export function planChange(docs, key) {
  if (!LOOKS.some(look => look.key === key)) throw new Error(t("unknown"));
  const updates = [], paths = new Set();
  let skipped = 0, protectedCount = 0;
  for (const doc of docs) {
    if (transformed(doc)) {
      protectedCount++;
      continue;
    }
    const path = profile(doc)?.[key];
    if (!usablePath(path)) {
      skipped++;
      continue;
    }
    if (activeLook(doc) === key) continue;
    const update = { _id: doc.id, [`flags.${ID}.activeLook`]: key };
    if (path !== currentImage(doc)) {
      paths.add(path);
      update[imageField(doc)] = path;
    }
    updates.push(update);
  }
  return { updates, paths, skipped, protectedCount };
}

export function shortcut(key, scope) {
  const look = LOOKS.find(item => item.key === key);
  if (!look || !Object.hasOwn(SCOPES, scope) || typeof scope !== "string") return null;
  return {
    name: `${look.title} · ${SCOPES[scope]}`,
    img: look.icon,
    type: "script",
    command: `const looks = game.modules.get("${ID}")?.api;
if (looks) await looks.apply("${key}", "${scope}");
else ui.notifications.warn(${JSON.stringify(t("enable"))});`
  };
}
