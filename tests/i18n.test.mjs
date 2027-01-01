import test from "node:test";
import assert from "node:assert/strict";
import { manifest, messages, read, setLanguage } from "./locale.mjs";
import { ACTIVITY_ID, featureData } from "../feature.mjs";
import { ID, LOOKS, SCOPES, shortcut } from "../looks.mjs";
import { t } from "../i18n.mjs";

test("the manifest and both dictionaries cover every label and placeholder", () => {
  assert.equal(manifest.id, ID);
  assert.deepEqual(Object.keys(messages).sort(), ["en", "ru"]);
  const source = ["main.mjs", "feature.mjs", "looks.mjs"].map(read).join("\n");
  const calls = [...source.matchAll(/\bt\("([\w]+)"|"SATokenLooks\.(\w+)"/g)];
  const keys = [...new Set(calls.map(m => m[1] || m[2]))].sort();
  assert.ok(keys.length > 0);
  assert.doesNotMatch(source, /[а-яё]/i);
  for (const dictionary of Object.values(messages)) {
    assert.deepEqual(Object.keys(dictionary).sort(), keys);
    for (const label of Object.values(dictionary)) assert.ok(label.trim());
  }
  const parameters = s => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const key of keys) {
    assert.doesNotMatch(messages.en[key], /[а-яё]/i);
    assert.deepEqual(parameters(messages.en[key]), parameters(messages.ru[key]), key);
  }
});

test("looks, shortcuts and new features use the current language with stable IDs", () => {
  setLanguage("ru");
  const ru = featureData();
  assert.equal(ru.name, "Смена облика");
  assert.equal(shortcut("armed", "party").name, "В броне с оружием · Вся группа");
  setLanguage("en");
  assert.deepEqual(LOOKS.map(l => l.title), ["Casual", "Armored", "Armed & Armored"]);
  assert.deepEqual(Object.values(SCOPES), ["Selected", "Entire Party"]);
  const en = featureData();
  assert.equal(en.name, "Change Appearance");
  assert.equal(en.system.activities[ACTIVITY_ID].name, en.name);
  assert.deepEqual(en.flags, ru.flags);
  assert.match(en.system.description.value, /Armor Class/);
  assert.equal(shortcut("armor", "selected").name, "Armored · Selected");
  assert.match(shortcut("armor", "selected").command, /Enable the Token Looks module/);
  assert.equal(t("updated", {look: "Casual", count: 2}), "“Casual” · Tokens updated · 2.");
  assert.equal(ru.name, "Смена облика");
});
