import { readFileSync } from "node:fs";

export function read(file) {
  return readFileSync(new URL("../" + file, import.meta.url), "utf8");
}

export const manifest = JSON.parse(read("module.json"));
export const messages = Object.fromEntries(
  manifest.languages.map(({lang, path}) => [lang, JSON.parse(read(path)).SATokenLooks])
);

export function setLanguage(lang) {
  globalThis.game = { i18n: {
    lang,
    localize(id) {
      const [namespace, key] = id.split(".");
      if (namespace !== "SATokenLooks" || !messages[lang][key]) throw new Error("Missing " + id);
      return messages[lang][key];
    },
    format(id, data) {
      return this.localize(id).replace(/\{(\w+)\}/g, (_, key) => data[key]);
    }
  }};
}
