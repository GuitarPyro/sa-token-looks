import { t } from "./i18n.mjs";
import {
  ID, LOOKS, SCOPES, activeLook, currentImage, planChange, profile, shortcut, targets, transformed, usablePath
} from "./looks.mjs";
import { ACTIVITY_ID, featureTarget, grantedFeature, isFeature, saveProfile } from "./feature.mjs";

let panel, personal, changing = false;

function report(error) {
  console.error(ID, error);
  ui.notifications.error(t("error"));
}

function media(path) {
  const video = /\.(webm|mp4|m4v|ogg|ogv)(?:[?#]|$)/i.test(path);
  const element = document.createElement(video ? "video" : "img");
  element.draggable = false;
  if (video) {
    element.muted = true;
    element.preload = "metadata";
  } else element.alt = "";
  return element;
}

// Verify the entire set before changing any token, including after files were moved.
function available(path) {
  if (!usablePath(path)) return Promise.resolve(false);
  return new Promise(resolve => {
    const item = media(path);
    const timer = setTimeout(() => finish(false), 12000);
    function finish(ok) {
      clearTimeout(timer);
      item.onload = item.onloadedmetadata = item.onerror = null;
      resolve(ok);
    }
    item.onload = item.onloadedmetadata = () => finish(true);
    item.onerror = () => finish(false);
    item.src = path;
  });
}

async function apply(key, scope = "selected") {
  if (!game.user.isGM) return;
  if (typeof scope !== "string" || !Object.hasOwn(SCOPES, scope)) {
    return ui.notifications.warn(t("macroInvalid"));
  }
  if (!canvas.ready) return ui.notifications.warn(t("loading"));
  const docs = targets(canvas, scope);
  if (!docs.length) return ui.notifications.warn(scope === "party"
    ? t("noParty") : t("selectTokens"));
  return changeImages(key, docs, () => game.user.isGM);
}

async function changeImages(key, docs, allowed) {
  if (changing || !allowed()) return;
  const look = LOOKS.find(item => item.key === key);
  if (!look) return ui.notifications.warn(t("unknown"));
  const scene = canvas.scene;
  changing = true;
  panel?.element?.querySelector(".sa-choices")?.setAttribute("inert", "");
  personal?.element?.querySelector(".sa-choices")?.setAttribute("inert", "");
  try {
    const { updates, paths, skipped, protectedCount } = planChange(docs, key);
    if (protectedCount) ui.notifications.info(protectedCount === docs.length
      ? t("formWarning") : t("protectedCount", {count: protectedCount}));
    if (skipped) ui.notifications.warn(t("skipped", {count: skipped}));
    if (!updates.length) {
      if (!skipped && !protectedCount) ui.notifications.info(t("already", {look: look.title}));
      return;
    }
    // A linked transformation may replace the actor on the very same token.
    // Never use a preloaded costume on a new actor or after a concurrent image change.
    const snapshots = new Map(docs.map(doc => [doc.id, {
      doc, actor: doc.baseActor, image: currentImage(doc), active: activeLook(doc), path: profile(doc)?.[key]
    }]));
    const files = [...paths];
    const checks = await Promise.all(files.map(available));
    if (!canvas.ready || canvas.scene !== scene || !allowed()) {
      return ui.notifications.warn(t("retry"));
    }
    const safeDocs = [];
    for (const row of updates) {
      const {doc, actor, image, active, path} = snapshots.get(row._id);
      if (scene.tokens.get(row._id) !== doc || transformed(doc) || doc.baseActor !== actor ||
        currentImage(doc) !== image || activeLook(doc) !== active || profile(doc)?.[key] !== path) continue;
      if (path !== image && !checks[files.indexOf(path)]) {
        const name = foundry.utils.escapeHTML(doc.name ?? t("hero"));
        return ui.notifications.warn(t("loadFailed", {name, look: look.title}));
      }
      safeDocs.push(doc);
    }
    if (safeDocs.length !== updates.length) {
      ui.notifications.info(t("changed"));
    }
    const batch = planChange(safeDocs, key).updates;
    if (!batch.length) return;
    const changed = await scene.updateEmbeddedDocuments("Token", batch, {saTokenLooks: true});
    if (changed.length !== batch.length) ui.notifications.warn(t("partial"));
    else ui.notifications.info(t("updated", {look: look.title, count: changed.length}));
    return changed;
  } catch (error) {
    report(error);
  } finally {
    changing = false;
    personal?.element?.querySelector(".sa-choices")?.removeAttribute("inert");
    refresh();
  }
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

function button(cls, label, action) {
  const node = el("button", cls, label);
  node.type = "button";
  node.addEventListener("click", () => Promise.resolve().then(action).catch(report));
  return node;
}

function preview(container, path, fallback) {
  const placeholder = el("i", "fa-solid " + fallback);
  if (!usablePath(path)) return container.replaceChildren(placeholder);
  const item = media(path);
  item.onerror = () => {
    if (item.parentElement === container) container.replaceChildren(placeholder);
  };
  item.src = path;
  container.replaceChildren(item);
}

function choiceCards(docs, choose, scope) {
  const choices = el("div", "sa-choices");
  choices.inert = changing;
  const active = docs.map(activeLook);
  for (const look of LOOKS) {
    const card = button("sa-choice", "", () => choose(look.key));
    const art = el("span", "sa-art");
    preview(art, docs.length === 1 ? profile(docs[0])[look.key] : look.icon, "fa-image");
    card.append(art, el("span", "", look.title));
    card.setAttribute("aria-pressed", String(active.every(key => key === look.key)));
    if (scope && game.user.isGM) {
      card.draggable = true;
      card.title = t("drag", {scope: SCOPES[scope]});
      card.addEventListener("dragstart", event => {
        event.dataTransfer.setData("text/plain", JSON.stringify({ type: ID, key: look.key, scope }));
        event.dataTransfer.effectAllowed = "copy";
      });
    }
    choices.append(card);
  }
  return choices;
}

class LooksPanel extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: ID,
    classes: ["sa-looks-window"],
    window: { title: "SATokenLooks.title", icon: "fa-solid fa-shirt" },
    position: { width: 454, height: "auto" }
  };

  scope = "selected";
  editing = null;

  async _renderHTML() {
    return this.editing ? this.editor(this.editing) : this.overview();
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  overview() {
    const body = el("div", "sa-body");
    const tabs = el("div", "sa-tabs");
    const groups = { selected: targets(canvas, "selected"), party: targets(canvas, "party") };
    for (const [key, title] of Object.entries(SCOPES)) {
      const tab = button("sa-tab", title, () => {
        this.scope = key;
        return this.render();
      });
      tab.setAttribute("aria-pressed", String(this.scope === key));
      tab.append(el("small", "", String(groups[key].length)));
      tabs.append(tab);
    }
    body.append(tabs);

    const docs = groups[this.scope];
    if (!docs.length) {
      const empty = el("div", "sa-empty");
      empty.append(el("i", "fa-solid fa-user-group"), el("strong", "",
        this.scope === "party" ? t("emptyParty") : t("emptySelection")));
      empty.append(el("span", "", this.scope === "party"
        ? t("addParty")
        : t("setup")));
      body.append(empty);
      return body;
    }

    const ready = docs.filter(doc => !transformed(doc) && profile(doc));
    if (ready.length) {
      const scope = this.scope;
      body.append(choiceCards(ready, key => apply(key, scope), scope));
    }

    const roster = el("div", "sa-roster");
    for (const doc of docs) {
      const row = el("div", "sa-row");
      const thumb = el("span", "sa-thumb");
      preview(thumb, currentImage(doc), "fa-user");
      const info = el("div", "sa-info");
      const config = profile(doc);
      const key = activeLook(doc);
      const active = LOOKS.find(look => look.key === key);
      const locked = transformed(doc);
      const state = locked ? t("protected") : !doc.baseActor ? t("noActor") :
        config ? active?.title ?? t("other") : t("notSet");
      info.append(el("strong", "", doc.name), el("span", "", state));
      row.append(thumb, info);
      if (locked) {
        const lock = el("i", "sa-protected fa-solid fa-shield-halved");
        lock.title = t("formWarning");
        row.append(lock);
      } else if (doc.baseActor) {
        const edit = button("sa-edit", config ? "" : t("configure"), () => {
          if (transformed(doc)) return ui.notifications.info(t("formWarning"));
          this.editing = doc;
          return this.render();
        });
        edit.prepend(el("i", "fa-solid fa-gear"));
        edit.title = t("configureActor", {name: doc.baseActor.name});
        edit.setAttribute("aria-label", edit.title);
        row.append(edit);
      }
      roster.append(row);
    }
    body.append(roster);
    if (docs.some(transformed)) body.append(el("div", "sa-hint", t("formHint")));
    else if (ready.length) body.append(el("div", "sa-hint", ready.length !== docs.length
      ? t("partialHint")
      : t("hotbarHint")));
    return body;
  }

  editor(doc) {
    const actor = doc.baseActor;
    const config = profile(doc);
    const body = el("div", "sa-body sa-editor");
    const fields = new Map();
    const status = el("div", "sa-status");
    status.setAttribute("role", "status");
    const back = () => {
      this.editing = null;
      return this.render();
    };
    body.append(el("strong", "sa-name", actor.name));
    for (const look of LOOKS) {
      const row = el("div", "sa-field");
      const field = el("file-picker");
      field.type = "imagevideo";
      field.name = look.key;
      field.id = ID + "-" + look.key;
      field.setAttribute("placeholder", t("file"));
      const path = config?.[look.key] ?? (look.key === "casual" ? currentImage(doc) : "");
      field.setAttribute("value", path || "");
      const thumb = button("sa-thumb", "", () => field.button?.click());
      thumb.title = t("chooseFile", {look: look.title});
      preview(thumb, path, "fa-image");
      const label = el("label", "", look.title);
      label.htmlFor = field.id;
      field.addEventListener("input", () => { status.textContent = ""; });
      field.addEventListener("change", () => preview(thumb, field.value, "fa-image"));
      fields.set(look.key, field);
      row.append(thumb, label, field);
      body.append(row);
    }
    const inclusion = el("label", "sa-inclusion");
    const party = el("input");
    party.type = "checkbox";
    party.checked = config?.party ?? true;
    inclusion.append(party, document.createTextNode(t("include")));
    body.append(inclusion);
    let grant;
    if (game.system?.id === "dnd5e" && actor.type === "character") {
      const feature = el("label", "sa-inclusion");
      grant = el("input");
      grant.type = "checkbox";
      grant.name = "grantFeature";
      grant.checked = !!grantedFeature(actor);
      feature.append(grant, document.createTextNode(t("grant")));
      body.append(feature, el("div", "sa-note", grant.checked
        ? t("revokeHint")
        : t("grantHint")));
    }
    const actions = el("div", "sa-actions");
    const cancel = button("sa-cancel", t("back"), back);
    const save = button("sa-save", t("save"), async () => {
      const next = { party: party.checked };
      for (const [key, field] of fields) next[key] = field.value.trim();
      const missing = LOOKS.find(item => !usablePath(next[item.key]));
      if (missing) {
        status.textContent = t("missing", {look: missing.title});
        return;
      }
      status.textContent = t("checking");
      body.inert = true;
      try {
        const valid = await Promise.all(LOOKS.map(item => available(next[item.key])));
        if (!body.isConnected) return;
        const failed = LOOKS.find((item, index) => !valid[index]);
        if (failed) {
          status.textContent = t("fileError", {look: failed.title});
          return;
        }
        if (transformed(doc)) {
          status.textContent = t("formWarning");
          return;
        }
        if (!game.user.isGM || !canvas.ready || canvas.scene.tokens.get(doc.id) !== doc || doc.baseActor !== actor) {
          status.textContent = t("tokenChanged");
          return;
        }
        await saveProfile(actor, next, grant?.checked, game.user);
        if (body.isConnected) await back();
      } catch (error) {
        status.textContent = t("saveFailed");
        throw error;
      } finally {
        body.inert = false;
      }
    });
    actions.append(cancel, save);
    body.append(status, actions);
    return body;
  }
}

class PersonalLooks extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: ID + "-player",
    classes: ["sa-looks-window"],
    window: { title: "SATokenLooks.feature", icon: "fa-solid fa-shirt" },
    position: { width: 454, height: "auto" }
  };

  async _renderHTML() {
    const { doc, actor, itemId } = this.target;
    const body = el("div", "sa-body");
    const config = profile(doc);
    body.append(el("strong", "sa-name", doc.name));
    body.append(choiceCards([doc], async key => {
      const allowed = () => this.rendered && featureTarget(canvas, game.user, actor, itemId).doc === doc
        && profile(doc)?.[key] === config[key];
      if (!allowed()) {
        ui.notifications.warn(transformed(doc) ? t("formWarning") :
          t("reopen"));
        return this.close();
      }
      if (activeLook(doc) === key) return this.close();
      const result = await changeImages(key, [doc], allowed);
      if (Array.isArray(result) && result.length) await this.close();
    }));
    return body;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }
}

async function openFeature(actor, itemId) {
  const {doc, error} = featureTarget(canvas, game.user, actor, itemId);
  if (error) return ui.notifications.warn(error);
  if (personal?.rendered) await personal.close();
  personal = new PersonalLooks();
  personal.target = {doc, actor, itemId};
  await personal.render({force: true});
}

// Synchronous cancellation prevents normal D&D5e consumption, rolls and chat.
Hooks.on("dnd5e.preUseActivity", activity => {
  if (game.system?.id !== "dnd5e" || activity?.id !== ACTIVITY_ID || !isFeature(activity.item)) return;
  openFeature(activity.item.actor, activity.item.id).catch(report);
  return false;
});

// ApplicationV2 queues renders. Keep updates received while the current DOM is
// being built, but never force a closed window back onto the screen.
function isOpen(app) {
  return app?.rendered || app?.state === foundry.applications.api.ApplicationV2.RENDER_STATES.RENDERING;
}

function refresh() {
  if (isOpen(personal) && transformed(personal.target.doc)) {
    personal.close().catch(report);
    ui.notifications.info(t("formWarning"));
  }
  if (panel?.editing && transformed(panel.editing)) panel.editing = null;
  if (isOpen(panel) && !panel.editing && !changing) panel.render().catch(report);
}

async function open() {
  if (!game.user.isGM) return;
  if (!canvas.ready) return ui.notifications.warn(t("openScene"));
  if (!panel?.rendered) {
    panel = new LooksPanel();
    if (!canvas.tokens.controlled.length && targets(canvas, "party").length) panel.scope = "party";
    await panel.render({ force: true });
  } else {
    await panel.maximize();
    panel.bringToFront();
  }
}

async function assignShortcut(bar, data, slot) {
  if (!game.user.isGM) return;
  const spec = shortcut(data.key, data.scope);
  if (!spec || !Number.isInteger(slot) || slot < 1 || slot > 50) return;
  if (bar.locked) return ui.notifications.warn(t("locked"));
  if (game.user.hotbar[slot]) return ui.notifications.warn(t("occupied"));
  const existing = game.macros.find(m => m.type === "script" && m.command === spec.command && m.isOwner);
  const macro = existing ?? await foundry.documents.Macro.create(spec);
  if (macro && !game.user.hotbar[slot] && !bar.locked) await game.user.assignHotbarMacro(macro, slot);
}

Hooks.once("init", () => {
  game.modules.get(ID).api = Object.freeze({ open, apply });
});

Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools || !game.user.isGM) return;
  tools[ID] = {
    name: ID, title: t("title"), icon: "fa-solid fa-shirt", button: true,
    order: Object.keys(tools).length, onChange: () => open().catch(report)
  };
});

Hooks.on("hotbarDrop", (bar, data, slot) => {
  if (data?.type !== ID) return;
  assignShortcut(bar, data, Number(slot)).catch(report);
  return false;
});

Hooks.on("controlToken", (token, controlled) => {
  if (!isOpen(panel) || panel.editing) return;
  if (controlled) panel.scope = "selected";
  refresh();
});
// Veto only this module's changes. D&D5e and other tools keep full control of
// their own transformations and of the previous image restored on reversion.
Hooks.on("preUpdateToken", (doc, diff, options) => {
  if (options?.saTokenLooks === true && transformed(doc)) return false;
});
Hooks.on("updateToken", (doc, diff) => {
  if (diff.texture || diff.ring || diff.name || diff.actorId || diff.flags?.dnd5e ||
      diff.flags?.["-=dnd5e"] || diff.flags?.[ID] || diff.flags?.["-=" + ID]) {
    refresh();
    if (!changing && isOpen(personal) && personal.target.doc === doc && !transformed(doc)) {
      const {actor, itemId} = personal.target;
      if (featureTarget(canvas, game.user, actor, itemId).doc === doc) personal.render().catch(report);
      else personal.close().catch(report);
    }
  }
});
Hooks.on("updateActor", (actor, diff) => {
  if (diff.flags?.[ID] || diff.flags?.dnd5e || diff.flags?.["-=dnd5e"]) refresh();
});
Hooks.on("createToken", refresh);
Hooks.on("deleteToken", refresh);
Hooks.on("canvasTearDown", () => {
  panel?.close();
  personal?.close();
});
