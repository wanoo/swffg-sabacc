/** Content installer — creates folders, macros, card stacks, journals, playlist and scenes
 *  in the world's language. Re-runnable: existing module-flagged documents are kept. */
import { MOD, A, t, findCards, findMacro } from "./util.mjs";
import { JOURNALS } from "./data/journals.mjs";

const MACROS = [
  { role: "sabacc-lobby",      folder: "sabacc",  img: "icons/svg/dice-target.svg" },
  { role: "croupier",          folder: "sabacc",  img: "icons/svg/cowled.svg", gmOnly: true },
  { role: "spike-new-round",   folder: "spike",   img: "icons/svg/card-joker.svg" },
  { role: "spike-my-hand",     folder: "spike",   img: "icons/svg/card-hand.svg" },
  { role: "spike-dice",        folder: "spike",   img: "icons/svg/dice-target.svg" },
  { role: "spike-reveal",      folder: "spike",   img: "icons/svg/eye.svg" },
  { role: "spike-pots",        folder: "spike",   img: "icons/svg/coins.svg" },
  { role: "kessel-new-game",   folder: "kessel",  img: "icons/svg/card-joker.svg" },
  { role: "kessel-my-hand",    folder: "kessel",  img: "icons/svg/card-hand.svg" },
  { role: "kessel-tokens-pot", folder: "kessel",  img: "icons/svg/coins.svg" },
  { role: "kessel-reveal",     folder: "kessel",  img: "icons/svg/eye.svg" },
];

const cardName = i18n => {
  if (!i18n) return "";
  const d = { ...i18n };
  if (d.suit) d.suit = t(`cards.suit.${d.suit}`);
  if (d.fam) d.fam = t(`cards.fam.${d.fam}`);
  if (d.tpl === "token") return t(`cards.token.${d.key}.name`);
  return t(`cards.${d.tpl}`, d);
};

async function ensureFolder(name, type, parent = null) {
  const existing = game.folders.find(f => f.type === type && f.name === name && (f.folder?.id ?? null) === (parent?.id ?? null));
  return existing ?? Folder.create({ name, type, folder: parent?.id ?? null });
}

export async function installContent({ force = false } = {}) {
  if (!game.user.isGM) return ui.notifications.warn(t("install.gmOnly"));
  const done = [];

  // ---- 1) macro folders + macros ----
  const fSabacc = await ensureFolder(t("folders.sabacc"), "Macro");
  const folders = {
    sabacc: fSabacc,
    spike:  await ensureFolder(t("folders.spike"), "Macro", fSabacc),
    kessel: await ensureFolder(t("folders.kessel"), "Macro", fSabacc),
  };
  for (const m of MACROS) {
    if (findMacro(m.role)) continue;
    await Macro.create({
      name: t(`macros.${m.role}`), type: "script", img: m.img,
      folder: folders[m.folder].id,
      command: `game.modules.get("${MOD}").api.run("${m.role}");`,
      ownership: { default: m.gmOnly ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      flags: { [MOD]: { role: m.role } },
    });
    done.push(t(`macros.${m.role}`));
  }

  // ---- 2) card stacks ----
  const { default: decks } = await import("./data/decks.json", { with: { type: "json" } });
  const fCards = await ensureFolder(t("folders.cards"), "Cards");
  for (const d of decks) {
    if (findCards(d.role)) continue;
    await Cards.create({
      name: t(`stacks.${d.role}`), type: "deck", img: d.img ?? `${A}spike/back.svg`,
      folder: fCards.id, flags: { [MOD]: { role: d.role } },
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED },
      cards: d.cards.map(c => ({
        name: cardName(c.i18n) || c.name, type: "base", suit: c.suit ?? "", value: c.value,
        description: c.i18n?.tpl === "token" ? t(`cards.token.${c.i18n.key}.desc`) : (c.description ?? ""),
        faces: c.faces, back: c.back ?? {},
        face: c.face ?? 0, // a null face renders the card back → "Unknown" names
        // kind (num/sylop/imposteur/jeton) drives Kessel logic — module flag + legacy world flag
        flags: c.kind ? { [MOD]: { kesselKind: c.kind }, world: { kesselKind: c.kind } } : {},
      })),
    });
    done.push(t(`stacks.${d.role}`));
  }
  for (const role of ["spike-discard", "kessel-discard-sang", "kessel-discard-sable", "kessel-tokens-played"]) {
    if (findCards(role)) continue;
    await Cards.create({ name: t(`stacks.${role}`), type: "pile", folder: fCards.id,
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }, flags: { [MOD]: { role } } });
    done.push(t(`stacks.${role}`));
  }
  // hands for every non-GM player (+ GM) — macros create missing ones on demand as well
  for (const u of game.users) {
    for (const game_ of ["spike", "kessel"]) {
      const role = `${game_}-hand`;
      if (findCards(role, u.id)) continue;
      await Cards.create({ name: t(`stacks.${role}`, { name: u.name }), type: "hand", folder: fCards.id,
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE, [u.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER },
        flags: { [MOD]: { role, userId: u.id } } });
    }
  }

  // ---- 3) journals (one entry per topic, FR + EN pages) ----
  const fJournal = await ensureFolder(t("folders.journal"), "JournalEntry");
  for (const j of JOURNALS) {
    if (game.journal.find(x => x.flags?.[MOD]?.role === j.role)) continue;
    await JournalEntry.create({
      name: t(`journals.${j.role}`), folder: fJournal.id, flags: { [MOD]: { role: j.role } },
      ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER },
      pages: j.pages.map((p, i) => ({ name: p.name, type: "text", sort: i * 10,
        text: { content: p.content, format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML } })),
    });
    done.push(t(`journals.${j.role}`));
  }

  // ---- 4) playlist ----
  if (!game.playlists.find(p => p.flags?.[MOD]?.role === "ambience")) {
    await Playlist.create({ name: t("playlist.name"), flags: { [MOD]: { role: "ambience" } },
      sounds: [{ name: t("playlist.track"), path: `${A}kessel/ambiance-sabacc.wav`, repeat: true, volume: 0.4 }] });
    done.push(t("playlist.name"));
  }

  // ---- 5) scenes (tiles re-wired to the freshly created macros) ----
  const { default: scenes } = await import("./data/scenes.json", { with: { type: "json" } });
  for (const s of scenes) {
    const role = s._role;
    const managed = game.scenes.find(x => x.flags?.[MOD]?.role === role);
    if (managed) {
      // scenes created by 1.2.0 on Foundry 14 came out without their background: put it back
      const level = managed.levels?.contents[0];
      if (level && !level.background?.src) { await level.update({ background: s.background }); done.push(t(`scenes.${role}`)); }
      continue;
    }
    const data = foundry.utils.deepClone(s);
    delete data._role;
    data.name = t(`scenes.${role}`);
    // Foundry 14 keeps the background on the scene's levels; a top-level background is ignored there
    if (game.release.generation >= 14) { data.levels = [{ name: data.name, background: data.background }]; delete data.background; }
    data.flags = { ...(data.flags ?? {}), [MOD]: { role } };
    for (const tl of data.tiles ?? []) {
      const actions = tl.flags?.["monks-active-tiles"]?.actions ?? [];
      for (const a of actions) {
        const id = a?.data?.entity?.id ?? "";
        if (id.startsWith("@macro:")) {
          const mac = findMacro(id.slice(7));
          if (mac) { a.data.entity.id = `Macro.${mac.id}`; a.data.entity.name = mac.name; }
        }
      }
    }
    await Scene.create(data);
    done.push(t(`scenes.${role}`));
  }

  await game.settings.set(MOD, "installedVersion", game.modules.get(MOD).version ?? "0.1.0");
  ui.notifications.info(t("install.done", { n: done.length }));
  return done;
}
