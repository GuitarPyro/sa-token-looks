import test from "node:test";
import assert from "node:assert/strict";
import { setLanguage } from "./locale.mjs";
import {ID, planChange, transformed} from "../looks.mjs";
import {
  ACTIVITY_ID, featureData, featureTarget, grantedFeature, isFeature, saveProfile
} from "../feature.mjs";

setLanguage("ru");
const FEATURE = "Смена облика";
const FORM_WARNING = "Смена облика недоступна во время превращения.";

const gm = {isGM: true};
const looks = Object.freeze({casual: "town.webp", armor: "suit.webp", armed: "battle.webp", party: true});

function item(id, data = featureData()) {
  return {id, ...data, getFlag: (scope, key) => data.flags?.[scope]?.[key]};
}

function hero(id = "hero") {
  const items = new Map();
  items.find = test => [...items.values()].find(test);
  const writes = [];
  let serial = 0;
  return {
    id, items, writes, type: "character", flags: {},
    getFlag(scope, key) { return this.flags[scope]?.[key]; },
    async setFlag(scope, key, value) {
      assert.deepEqual([scope, key], [ID, "looks"]);
      writes.push("save");
      this.flags[scope] = {[key]: {...this.getFlag(scope, key), ...value}};
    },
    async createEmbeddedDocuments(kind, docs, options) {
      assert.equal(kind, "Item");
      assert.equal(docs.length, 1);
      assert.equal(options.renderSheet, false);
      writes.push("create");
      const created = item("feature-" + ++serial, docs[0]);
      items.set(created.id, created);
      return [created];
    },
    async deleteEmbeddedDocuments(kind, ids) {
      assert.equal(kind, "Item");
      writes.push("delete");
      for (const id of ids) assert.ok(items.delete(id));
    },
    testUserPermission(user, level) {
      assert.equal(level, "OWNER");
      return user.owned.has(this.id);
    }
  };
}

function token(baseActor, id, {hidden = false, writable = true} = {}) {
  return {
    baseActor, id, hidden,
    canUserModify(user, action) {
      assert.equal(action, "update");
      return writable && user.owned.has(baseActor.id);
    }
  };
}

function board(docs, selected = []) {
  return {ready: true, scene: {tokens: docs}, tokens: {controlled: selected.map(document => ({document}))}};
}

async function setup() {
  const actor = hero();
  await saveProfile(actor, looks, true, gm);
  const user = {isGM: false, character: actor, owned: new Set([actor.id])};
  return {actor, user, doc: token(actor, "a"), id: grantedFeature(actor).id};
}

function denied(result) {
  assert.ok(result.error);
  assert.equal(result.doc, undefined);
}

test("the D&D5e feature has one stable utility activity and an explicit module marker", () => {
  const data = featureData();
  assert.equal(data.name, "Смена облика");
  assert.equal(data.type, "feat");
  assert.equal(data.flags[ID].feature, true);
  assert.match(ACTIVITY_ID, /^[a-zA-Z0-9]{16}$/);
  assert.deepEqual(Object.keys(data.system.activities), [ACTIVITY_ID]);
  const activity = data.system.activities[ACTIVITY_ID];
  assert.equal(activity._id, ACTIVITY_ID);
  assert.equal(activity.type, "utility");
  assert.equal(activity.activation.type, "special");
  assert.ok(isFeature(item("ok")));
  assert.ok(!isFeature(item("unmarked", {type: "feat", name: FEATURE})));
  assert.ok(!isFeature(item("wrong-type", {...data, type: "spell"})));
  assert.ok(!isFeature(null));
});

test("grant and revoke are idempotent and preserve unrelated feats with the same name", async () => {
  const actor = hero();
  const unrelated = item("other", {type: "feat", name: FEATURE});
  actor.items.set(unrelated.id, unrelated);
  await saveProfile(actor, looks, true, gm);
  const feat = grantedFeature(actor);
  assert.ok(feat && feat !== unrelated);
  assert.deepEqual(actor.getFlag(ID, "looks"), {...looks, featureId: feat.id});
  await saveProfile(actor, {...looks, party: false}, true, gm);
  assert.equal(grantedFeature(actor), feat);
  assert.equal(actor.getFlag(ID, "looks").party, false);
  await saveProfile(actor, looks, false, gm);
  await saveProfile(actor, looks, false, gm);
  assert.equal(grantedFeature(actor), null);
  assert.deepEqual(actor.getFlag(ID, "looks"), {...looks, featureId: null});
  assert.deepEqual([...actor.items.values()], [unrelated]);
  assert.deepEqual(actor.writes, ["create", "save", "save", "save", "delete", "save"]);
});

test("a stale grant cannot delete an unrelated item and a marked orphan is reused", async () => {
  const actor = hero();
  actor.items.set("wrong", item("wrong", {name: FEATURE, type: "feat"}));
  actor.items.set("orphan", item("orphan"));
  await actor.setFlag(ID, "looks", {...looks, featureId: "wrong"});
  assert.equal(grantedFeature(actor), null);
  await saveProfile(actor, looks, false, gm);
  assert.equal(actor.items.size, 2);
  await saveProfile(actor, looks, true, gm);
  assert.equal(grantedFeature(actor), actor.items.get("orphan"));
  assert.ok(!actor.writes.includes("create"));
  await saveProfile(actor, {...looks, armor: "new.webp"}, undefined, gm);
  assert.equal(grantedFeature(actor).id, "orphan");
  assert.equal(actor.getFlag(ID, "looks").armor, "new.webp");
});

test("a player cannot grant, revoke or edit the profile, even as the owner", async () => {
  const {actor, user, id} = await setup();
  for (const grant of [true, false, undefined]) {
    await assert.rejects(saveProfile(actor, {armed: "changed.webp"}, grant, user), /ведущий/);
  }
  assert.deepEqual(actor.writes, ["create", "save"]);
  assert.deepEqual(actor.getFlag(ID, "looks"), {...looks, featureId: id});
});

test("a failed profile write leaves the previous feature in place", async () => {
  const {actor, id} = await setup();
  actor.setFlag = async () => { throw new Error("write failed"); };
  await assert.rejects(saveProfile(actor, looks, false, gm), /write failed/);
  assert.equal(grantedFeature(actor).id, id);
  assert.deepEqual(actor.writes, ["create", "save"]);
});

test("only the correct live feature on the permitted character can target its token", async () => {
  const {actor, user, doc, id} = await setup();
  const other = hero("other");
  await saveProfile(other, looks, true, gm);
  const foreign = token(other, "b");
  const canvas = board([foreign, doc], [foreign]);
  assert.equal(featureTarget(canvas, user, actor, id).doc, doc);
  denied(featureTarget(canvas, {...user, owned: new Set()}, actor, id));
  user.owned.add(other.id);
  denied(featureTarget(canvas, user, other, grantedFeature(other).id));
  denied(featureTarget(canvas, user, actor, null));
  actor.items.set("copy", item("copy"));
  denied(featureTarget(canvas, user, actor, "copy"));
  actor.type = "npc";
  denied(featureTarget(canvas, user, actor, id));
  actor.type = "character";
  await saveProfile(actor, looks, false, gm);
  denied(featureTarget(canvas, user, actor, id));
});

test("hidden and read-only copies are excluded for players, the GM can use a hidden copy", async () => {
  const {actor, user, doc, id} = await setup();
  const hidden = token(actor, "hidden", {hidden: true});
  const locked = token(actor, "locked", {writable: false});
  denied(featureTarget(board([hidden, locked], [hidden]), user, actor, id));
  assert.equal(featureTarget(board([hidden, locked, doc]), user, actor, id).doc, doc);
  assert.equal(featureTarget(board([hidden]), gm, actor, id).doc, hidden);
});

test("multiple copies require exactly one matching, current selection", async () => {
  const {actor, user, doc, id} = await setup();
  const copy = token(actor, "copy");
  const foreign = token(hero("other"), "b");
  const pick = selected => featureTarget(board([doc, copy, foreign], selected), user, actor, id);
  for (const selected of [[], [doc, copy], [foreign], [token(actor, "copy")]]) denied(pick(selected));
  assert.equal(pick([copy, foreign]).doc, copy);
  assert.equal(pick([doc]).doc, doc);
});

test("a synthetic actor targets only its own token and needs a marked item on both actors", async () => {
  const {actor, user, doc, id} = await setup();
  const copy = token(actor, "copy");
  const synthetic = {isToken: true, token: copy, items: new Map([[id, item(id)]])};
  const canvas = board([doc, copy], [doc]);
  assert.equal(featureTarget(canvas, user, synthetic, id).doc, copy);
  denied(featureTarget(board([doc]), user, synthetic, id));
  synthetic.items.clear();
  denied(featureTarget(canvas, user, synthetic, id));
  synthetic.items.set(id, item(id, {type: "feat", name: FEATURE}));
  denied(featureTarget(canvas, user, synthetic, id));
  synthetic.items.set(id, item(id));
  actor.items.delete(id);
  denied(featureTarget(canvas, user, synthetic, id));
});

test("missing or loading scenes and missing actors cannot produce a target", async () => {
  const {actor, user, doc, id} = await setup();
  for (const canvas of [null, {ready: true}, {...board([doc]), ready: false}, board([])]) {
    denied(featureTarget(canvas, user, actor, id));
  }
  denied(featureTarget(board([doc]), user, null, id));
});

test("linked polymorph protects both the original and the transformed character sheet, then releases", async () => {
  const {actor, user, doc, id} = await setup();
  const form = {...actor, id:"wolf", flags:{...actor.flags, dnd5e:{isPolymorphed:true}}};
  Object.assign(doc, {baseActor:form, actor:form, texture:{src:"wolf.webp"},
    flags:{dnd5e:{originalActor:actor.id, isPolymorphed:true, previousTokenData:{texture:{src:looks.armor}}}}});
  const canvas = board([doc]);
  assert.equal(featureTarget(canvas,user,actor,id).error, FORM_WARNING);
  assert.equal(featureTarget(canvas,user,form,id).error, FORM_WARNING);
  assert.deepEqual(planChange([doc],"casual").updates,[]);
  await assert.rejects(saveProfile(form, looks, true, gm), /превращения/);
  Object.assign(doc, {actor,baseActor:actor,texture:doc.flags.dnd5e.previousTokenData.texture,flags:{}});
  assert.equal(featureTarget(canvas,user,actor,id).doc,doc);
  assert.equal(doc.texture.src,looks.armor);
  assert.equal(planChange([doc],"casual").updates.length,1);
});

test("unlinked token is protected between D&D5e updates and throughout wild shape", async () => {
  const {actor, user, doc, id} = await setup();
  const synthetic = {...actor, isToken:true, token:doc};
  Object.assign(doc,{actor:synthetic,flags:{dnd5e:{previousActorData:{}}},texture:{src:"bear.webp"}});
  const canvas = board([doc]);
  assert.equal(featureTarget(canvas,user,actor,id).error,FORM_WARNING);
  assert.equal(featureTarget(canvas,user,synthetic,id).error,FORM_WARNING);
  doc.flags = {};
  synthetic.isPolymorphed = true;
  assert.equal(featureTarget(canvas,user,actor,id).error,FORM_WARNING);
  assert.equal(transformed(doc),true);
  const partyMember = {...token(actor,"b"),texture:{src:looks.casual}};
  const plan = planChange([doc,partyMember],"armed");
  assert.equal(plan.protectedCount,1);
  assert.deepEqual(plan.updates,[{_id:"b","texture.src":looks.armed,"flags.sa-token-looks.activeLook":"armed"}]);
  synthetic.isPolymorphed = false;
  synthetic.flags = {dnd5e:{originalActor:actor.id}};
  assert.equal(transformed(doc),false);
});
