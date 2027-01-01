// Resolve labels on demand. Foundry loads module scripts before translations.
export function t(key, data) {
  const id = "SATokenLooks." + key;
  return data ? game.i18n.format(id, data) : game.i18n.localize(id);
}
