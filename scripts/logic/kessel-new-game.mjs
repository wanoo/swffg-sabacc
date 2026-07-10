/** Kessel Sabacc — new game / new deal: resets decks, deals cards & shift tokens, handles buy-in and NPC hands. */
import { MOD, A, t, findCards, resetFlag } from "../util.mjs";

export default async function run(scope = {}) {
  if (!game.user.isGM) { ui.notifications.warn(t("common.gmOnly")); return; }
  const deckSang = findCards("kessel-deck-sang"), deckSable = findCards("kessel-deck-sable"),
        defSang = findCards("kessel-discard-sang"), defSable = findCards("kessel-discard-sable"),
        tokDeck = findCards("kessel-tokens");
  if (!deckSang || !deckSable || !defSang || !defSable) { ui.notifications.error(t("kessel.err.noTable")); return; }
  const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
  const say = inner => ChatMessage.create({ speaker: { alias: t("kessel.alias") }, content: CARD(inner) });
  const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser");
  const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
  const allStats = () => foundry.utils.deepClone(deckSang.getFlag("world", "kstats") ?? {});
  const CRED = "system.stats.credits.value";
  const actorOfUid = uid => String(uid).startsWith("npc:") ? null : (game.users.get(uid)?.character ?? null);
  const kHands = () => game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
  let dlg = null;

  function show() {
    const allHands = kHands();
    const rows = allHands.map(h => {
      const uid = uidOf(h), isNpc = String(uid).startsWith("npc:"), u = game.users.get(uid);
      return `<div style="display:flex;align-items:center;gap:6px;margin:3px 0"><label style="display:flex;gap:8px;align-items:center;flex:1"><input type="checkbox" class="h" data-id="${h.id}" ${u?.active || u?.isGM || isNpc ? "checked" : ""}> ${pname(h)} ${isNpc ? "🤖" : (u?.active ? "🟢" : "⚪")}</label>${isNpc ? `<a class="delh" data-id="${h.id}" title="${t("kessel.newGame.deleteNpc")}" style="cursor:pointer">🗑️</a>` : ""}</div>`;
    }).join("");
    const content = `<div style="font-size:13px"><p><b>${t("kessel.newGame.players")}</b></p>${rows}
      <div style="display:flex;gap:6px;align-items:center;margin:6px 0"><input id="npcname" type="text" placeholder="${t("kessel.newGame.npcPlaceholder")}" style="flex:1"><button id="addnpc" type="button" style="width:90px">${t("kessel.newGame.addNpc")}</button></div>
      <hr>
      <div class="form-group"><label>${t("kessel.newGame.startChips")}</label><select id="chips"><option>4</option><option selected>6</option><option>8</option></select></div>
      <div class="form-group"><label>${t("kessel.newGame.buyin")}</label><input id="buyin" type="number" value="100" style="width:80px"></div>
      <label style="font-size:12px;display:block"><input type="checkbox" id="debit" checked> ${t("kessel.newGame.debit")}</label>
      <label style="font-size:12px;display:block"><input type="checkbox" id="keep"> ${t("kessel.newGame.keep")}</label>
      <p style="opacity:.75;font-size:11px">${t("kessel.newGame.hint")}</p></div>`;
    dlg = new Dialog({ title: t("kessel.newGame.title"), content, buttons: {
      ok: { icon: '<i class="fas fa-random"></i>', label: t("kessel.newGame.deal"), callback: async (html) => {
        const sel = [...html[0].querySelectorAll(".h:checked")].map(e => game.cards.get(e.dataset.id)).filter(Boolean);
        if (sel.length < 2) { ui.notifications.warn(t("kessel.newGame.needTwo")); return; }
        const chips = +html[0].querySelector("#chips").value, buyin = +html[0].querySelector("#buyin").value;
        const keep = html[0].querySelector("#keep").checked, debit = html[0].querySelector("#debit").checked;
        for (const d of [deckSang, deckSable, tokDeck]) await (d.recall ?? d.reset).call(d, { chatNotification: false });
        for (const d of [deckSang, deckSable, tokDeck]) await d.shuffle({ chatNotification: false });
        await deckSang.deal(sel, 1, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
        await deckSable.deal(sel, 1, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
        await tokDeck.deal(sel, 3, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
        await deckSang.deal([defSang], 1, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
        await deckSable.deal([defSable], 1, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
        const ks = keep ? allStats() : {};
        for (const h of sel) { const uid = uidOf(h); if (!keep || !ks[uid]) ks[uid] = { chips, invested: 0, freeDraw: 0 }; else { ks[uid].invested = 0; ks[uid].freeDraw = 0; } }
        await resetFlag(deckSang, "world", "kstats", ks);
        await resetFlag(deckSang, "world", "kmods", { immune: [], embargo: [] });
        await deckSang.setFlag("world", "kpending", []);
        await deckSang.unsetFlag("world", "krig");
        let credTxt = "";
        if (!keep) {
          await deckSang.setFlag("world", "pot", buyin * sel.length);
          if (debit) {
            const paid = [], manual = [], broke = [];
            for (const h of sel) {
              const a = actorOfUid(uidOf(h));
              if (!a) { manual.push(pname(h)); continue; }
              const cur = foundry.utils.getProperty(a, CRED) ?? 0;
              if (cur < buyin) { broke.push(t("kessel.newGame.brokeEntry", { name: pname(h), n: cur })); continue; }
              await a.update({ [CRED]: cur - buyin }); paid.push(pname(h));
            }
            credTxt = `<div style="font-size:12px;margin-top:3px">💳 ${paid.length ? t("kessel.newGame.debited", { names: paid.join(", ") }) : ""}${manual.length ? t("kessel.newGame.manual", { names: manual.join(", ") }) : ""}${broke.length ? `<span style="color:#e8626d">${t("kessel.newGame.broke", { names: broke.join(", ") })}</span>` : ""}</div>`;
          }
        }
        const names = sel.map(pname).join(", ");
        say(`<h3 style="margin:.1em 0;color:#c9a54a">${keep ? t("kessel.newGame.chat.titleDeal") : t("kessel.newGame.chat.titleNew")}</h3>
          <div>${keep ? t("kessel.newGame.chat.lineKeep", { names }) : t("kessel.newGame.chat.line", { names, chips, pot: buyin * sel.length })}</div>${credTxt}
          <div style="margin-top:4px;font-size:12px;opacity:.85">${t("kessel.newGame.chat.rules")}</div>`);
      } },
      cancel: { icon: '<i class="fas fa-times"></i>', label: t("common.cancel") },
    }, default: "ok",
    render: (html) => {
      html[0].querySelector("#addnpc").addEventListener("click", async () => {
        const nom = html[0].querySelector("#npcname").value.trim();
        if (!nom) return ui.notifications.warn(t("kessel.newGame.npcNameWarn"));
        await Cards.create({ name: t("stacks.kessel-hand", { name: nom }), type: "hand", img: `${A}kessel/dos.png`,
          ownership: { default: 0 }, flags: { [MOD]: { role: "kessel-hand", userId: `npc:${nom}:${foundry.utils.randomID(4)}` } } });
        ui.notifications.info(t("kessel.newGame.npcJoined", { name: nom }));
        dlg?.close();
        show();
      });
      html[0].querySelectorAll(".delh").forEach(b => b.addEventListener("click", async ev => {
        await game.cards.get(ev.currentTarget.dataset.id)?.delete();
        dlg?.close();
        show();
      }));
    } });
    dlg.render(true);
  }
  show();
}
