import test from "node:test";
import assert from "node:assert/strict";
import { setLanguage } from "./locale.mjs";
import {
  ID, LOOKS, SCOPES, activeLook, currentImage, imageField, planChange, profile, shortcut, targets, usablePath
} from "../looks.mjs";

setLanguage("ru");

const paths = Object.freeze({
  casual: "Герои/Герой в городе.webp",
  armor: "heroes/one/armor.webp",
  armed: "heroes/one/armed.webm",
  party: true
});

function token(id, looks = paths, src = paths.casual) {
  return {
    id, name: "Герой", texture: Object.freeze({src, scaleX: -1}), x: 45, y: 120,
    baseActor: {
      getFlag(namespace, key) {
        assert.deepEqual([namespace, key], ["sa-token-looks", "looks"]);
        return looks;
      }
    }
  };
}

function board(docs, selected = []) {
  const tokens = new Map(docs.map(doc => [doc.id, doc]));
  tokens.filter = fn => [...tokens.values()].filter(fn);
  return {ready: true, scene: {tokens}, tokens: {controlled: selected.map(document => ({document}))}};
}

test("selection requires the exact documents currently on the scene", () => {
  const a = token("a"), b = token("b", {...paths, party: false});
  const stale = token("a"), deleted = token("c");
  assert.deepEqual(targets(board([a, b], [stale, b, deleted]), "selected"), [b]);
  assert.deepEqual(targets(board([a, b]), "selected"), []);
  assert.deepEqual(targets(board([a, b], [b, a]), "selected"), [b, a]);
});

test("party uses explicit world actor opt-in, independent of selection or synthetic actors", () => {
  const member = token("member"), guest = token("guest", {...paths, party: false});
  const stray = {id: "stray", baseActor: null};
  guest.actor = member.baseActor;
  assert.equal(profile(guest).party, false);
  const canvas = board([guest, member, stray, token("unset", {}), token("string", {party: "true"})], [guest]);
  assert.deepEqual(targets(canvas, "party"), [member]);
  assert.deepEqual(targets(canvas, "everyone"), []);
  for (const scope of ["selected", "party"]) {
    assert.deepEqual(targets({...canvas, ready: false}, scope), []);
    assert.deepEqual(targets({...canvas, scene: null}, scope), []);
  }
});

test("all nine source/destination combinations are direct, idempotent and only set the image and look key", () => {
  const keys = ["casual", "armor", "armed"];
  assert.deepEqual(LOOKS.map(look => look.key), keys);
  for (const from of keys) {
    const doc = Object.freeze(token("hero", paths, paths[from]));
    for (const to of keys) {
      const updates = from === to ? [] : [{_id: doc.id, "texture.src": paths[to], "flags.sa-token-looks.activeLook":to}];
      assert.deepEqual(planChange([doc], to), {
        updates, paths: new Set(from === to ? [] : [paths[to]]), skipped: 0, protectedCount: 0
      });
    }
  }
  assert.throws(() => planChange([token("a")], "next"), /Неизвестный облик/);
});

test("each token gets its own art, repeated files load once, missing looks are skipped", () => {
  const other = "heroes/two/armor.png";
  const docs = [token("a"), token("b", {...paths, armor: other}), token("copy"),
    token("already", paths, paths.armor), token("missing", {}), {id: "orphan"}, token("bad", {armor: " "})];
  assert.deepEqual(planChange(docs, "armor"), {
    updates: [
      {_id: "a", "texture.src": paths.armor, "flags.sa-token-looks.activeLook":"armor"},
      {_id: "b", "texture.src": other, "flags.sa-token-looks.activeLook":"armor"},
      {_id: "copy", "texture.src": paths.armor, "flags.sa-token-looks.activeLook":"armor"}
    ],
    paths: new Set([paths.armor, other]), skipped: 3, protectedCount: 0
  });
});

test("enabled ring with an explicit subject changes only that subject, preserving the portrait", () => {
  const ring = {enabled: true, subject: {texture: paths.casual}};
  const doc = {...token("a", paths, "portrait.webp"), ring, _source: {ring}};
  assert.equal(imageField(doc), "ring.subject.texture");
  assert.equal(currentImage(doc), paths.casual);
  assert.deepEqual(planChange([doc], "casual").updates, []);
  assert.deepEqual(planChange([doc], "armed").updates, [{_id: "a", "ring.subject.texture": paths.armed, "flags.sa-token-looks.activeLook":"armed"}]);
  assert.equal(doc.texture.src, "portrait.webp");
  assert.equal(ring.subject.texture, paths.casual);
});

test("inferred or disabled ring subjects are left untouched", () => {
  const ring = {enabled: true, subject: {texture: "alternate.webp"}};
  const inferred = {...token("i"), ring, _source: {ring: {enabled: true, subject: {texture: null}}}};
  const disabled = {...token("d"), ring: {...ring, enabled: false}, _source: {ring}};
  for (const doc of [inferred, disabled]) {
    assert.equal(currentImage(doc), paths.casual);
    assert.deepEqual(planChange([doc], "armor").updates, [{_id: doc.id, "texture.src": paths.armor, "flags.sa-token-looks.activeLook":"armor"}]);
  }
});

test("an animation frame never overrides the saved token image or a quick reversal", () => {
  for (const [from,to] of [["armed","casual"], ["casual","armed"], ["armor","casual"]]) {
    const doc = {...token("a",paths,paths[from]), _source:{texture:{src:paths[to]}}};
    assert.equal(currentImage(doc),paths[to]);
    assert.equal(activeLook(doc),to);
    assert.equal(planChange([doc],to).updates.length,0);
    assert.equal(planChange([doc],from).updates[0]["texture.src"],paths[from]);
    assert.equal(doc.texture.src,paths[from]);
  }
});

test("an explicit ring subject reads its committed path even while the old texture is visible", () => {
  const ring = {enabled:true,subject:{texture:paths.armed}};
  const doc = {...token("r",paths,"portrait.webp"),ring,_source:{ring:{enabled:true,subject:{texture:paths.casual}}}};
  assert.equal(currentImage(doc),paths.casual);
  assert.equal(activeLook(doc),"casual");
  assert.deepEqual(planChange([doc],"armed").updates,[{_id:"r","ring.subject.texture":paths.armed,"flags.sa-token-looks.activeLook":"armed"}]);
  assert.equal(doc.texture.src,"portrait.webp");
});

test("matching files persist a distinct look on each token without a texture update", () => {
  const same = {...paths,armor:paths.casual,armed:paths.casual};
  const a = token("a",same);
  const b = {...a,id:"b",flags:{[ID]:{activeLook:"armor"}}};
  assert.equal(activeLook(a),"casual");
  assert.equal(activeLook(b),"armor");
  const plan = planChange([a,b],"armor");
  assert.deepEqual(plan.updates,[{_id:"a","flags.sa-token-looks.activeLook":"armor"}]);
  assert.equal(plan.paths.size,0);
  assert.equal(planChange([b],"armor").updates.length,0);
  assert.equal(activeLook({...b,flags:{[ID]:{activeLook:"unknown"}}}),"casual");
});

test("a stale flag cannot override a new image from Foundry or an external module", () => {
  const doc = {...token("a"),flags:{[ID]:{activeLook:"armed"}}};
  assert.equal(activeLook(doc),"casual");
  assert.equal(activeLook({...doc,texture:{src:"disguise.webp"}}),null);
  assert.equal(activeLook({...doc,flags:{...doc.flags,dnd5e:{isPolymorphed:true}}}),null);
});

test("file paths accept Foundry assets and HTTP media, reject empty and unsupported schemes", () => {
  for (const path of [paths.casual, "/assets/a.png", "https://cdn.example/a.webm?v=2", "http://localhost/a.svg"]) {
    assert.equal(usablePath(path), true);
  }
  for (const path of [undefined, null, 0, " ", "data:text/plain,x", "file:///tmp/test.png", "https://"]) {
    assert.equal(usablePath(path), false);
  }
});

test("all six hotbar scripts execute the requested look and scope and warn if disabled", async () => {
  const AsyncFunction = (async () => {}).constructor;
  assert.deepEqual(Object.keys(SCOPES), ["selected", "party"]);
  const names = new Set();
  for (const {key, title, icon} of LOOKS) {
    for (const [scope, label] of Object.entries(SCOPES)) {
      const spec = shortcut(key, scope);
      assert.equal(spec.type, "script");
      assert.equal(spec.img, icon);
      assert.equal(spec.name, `${title} · ${label}`);
      names.add(spec.name);
      const run = new AsyncFunction("game", "ui", "scope", spec.command);
      const calls = [], warnings = [];
      const api = {apply: (...args) => calls.push(args)};
      const game = {modules: new Map([[ID, {api}]])};
      const ui = {notifications: {warn: message => warnings.push(message)}};
      await run(game, ui, {});
      assert.deepEqual(warnings, []);
      game.modules.clear();
      await run(game, ui, {});
      assert.equal(warnings.length, 1);
      assert.deepEqual(calls, [[key, scope]]);
    }
  }
  assert.equal(names.size, 6);
  for (const invalid of ["next", "constructor", "__proto__", ["party"], null, undefined]) {
    assert.equal(shortcut("casual", invalid), null);
    assert.equal(shortcut(invalid, "selected"), null);
  }
});
