import { t } from "./i18n.mjs";
import { ID, LOOKS, profile, transformed, transformedActor } from "./looks.mjs";

export const ACTIVITY_ID = "saChangeLooks001";

export function featureData() {
  return {
    name: t("feature"),
    type: "feat",
    img: LOOKS[0].icon,
    flags: { [ID]: { feature: true } },
    system: {
      type: { value: "feat", subtype: "general" },
      description: {
        value: `<p>${t("featureDescription")}</p>`
      },
      activities: {
        [ACTIVITY_ID]: {
          _id: ACTIVITY_ID, type: "utility", name: t("feature"),
          activation: { type: "special" }
        }
      }
    }
  };
}

export function isFeature(item) {
  return item?.type === "feat" && item.getFlag(ID, "feature") === true;
}

export function grantedFeature(actor) {
  const id = actor?.getFlag(ID, "looks")?.featureId;
  const item = id && actor.items.get(id);
  return isFeature(item) ? item : null;
}

// Only the GM editor calls this. Never remove an unrelated item with the same name.
export async function saveProfile(actor, next, grant, user) {
  if (!user.isGM) throw new Error(t("gmOnly"));
  if (transformedActor(actor)) throw new Error(t("formWarning"));
  if (grant === undefined) return actor.setFlag(ID, "looks", next);
  const prior = grantedFeature(actor);
  let item = prior;
  if (grant && !item) {
    item = actor.items.find(isFeature);
    if (!item) {
      [item] = await actor.createEmbeddedDocuments("Item", [featureData()], {renderSheet: false});
    }
    if (!isFeature(item)) throw new Error(t("createFailed"));
  }
  await actor.setFlag(ID, "looks", {...next, featureId: grant ? item.id : null});
  if (!grant && prior && actor.items.get(prior.id) === prior) {
    await actor.deleteEmbeddedDocuments("Item", [prior.id]);
  }
}

// D&D5e dispatches a clone of the activity. Resolve the real item by its embedded ID.
export function featureTarget(board, user, actor, itemId) {
  if (!board?.ready || !board.scene) return {error: t("openScene")};
  const base = actor?.isToken ? actor.token?.baseActor : actor;
  const denied = {error: t("ownerOnly")};
  if (transformedActor(actor) || transformedActor(base) || (actor?.isToken && transformed(actor.token))) {
    return {error: t("formWarning")};
  }
  if (!base || base.type !== "character") return denied;
  if (!user.isGM && (!base.testUserPermission(user, "OWNER") ||
    (user.character && user.character.id !== base.id))) return denied;
  if (!itemId || grantedFeature(base)?.id !== itemId || !isFeature(actor.items.get(itemId))) {
    return {error: t("askFeature")};
  }

  const candidates = board.scene.tokens.filter(doc =>
    doc.baseActor === base && (!actor.isToken || doc === actor.token) &&
    (user.isGM || (!doc.hidden && doc.canUserModify(user, "update"))));
  if (!candidates.length) {
    // The original character sheet may still be open after a linked transformation.
    const shape = board.scene.tokens.find(doc => (user.isGM || !doc.hidden) &&
      doc.flags?.dnd5e?.originalActor === base.id && transformed(doc));
    return {error: shape ? t("formWarning") : t("unavailable")};
  }
  const selected = candidates.filter(doc => board.tokens.controlled.some(t => t.document === doc));
  const doc = candidates.length === 1 ? candidates[0] : selected.length === 1 ? selected[0] : null;
  if (!doc) return {error: t("copies")};
  if (transformed(doc)) return {error: t("formWarning")};
  if (!profile(doc)) return {error: t("askSetup")};
  return {doc};
}
