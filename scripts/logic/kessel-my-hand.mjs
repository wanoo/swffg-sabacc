/** Kessel Sabacc — player hand: view cards, draw (deck/discard), stand, play shift tokens. */
import { MOD, t, findCards, autoHeight } from "../util.mjs";

export default async function run(scope = {}) {
  const deckSang = findCards("kessel-deck-sang"), deckSable = findCards("kessel-deck-sable"),
        defSang = findCards("kessel-discard-sang"), defSable = findCards("kessel-discard-sable"),
        tokPlayed = findCards("kessel-tokens-played");
  const hands = game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
  if (!deckSang || !deckSable || !defSang || !defSable) { ui.notifications.error(t("kessel.err.noTable")); return; }
  const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
  const say = inner => ChatMessage.create({ speaker: { alias: t("kessel.alias") }, content: CARD(inner) });
  const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser");
  const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
  const allStats = () => foundry.utils.deepClone(deckSang.getFlag("world", "kstats") ?? {});
  const statsOf = u => allStats()[u] ?? { chips: 0, invested: 0, freeDraw: 0 };
  const setStatsOf = async (u, s) => { const a = allStats(); a[u] = s; await deckSang.setFlag("world", "kstats", a); };
  const modsGet = () => foundry.utils.deepClone(deckSang.getFlag("world", "kmods") ?? { immune: [], embargo: [] });
  const modsSet = m => deckSang.setFlag("world", "kmods", m);
  const pendGet = () => foundry.utils.deepClone(deckSang.getFlag("world", "kpending") ?? []);
  const pendSet = p => deckSang.setFlag("world", "kpending", p);
  const gameCards = h => h.cards.contents.filter(c => c.suit !== "jeton");
  const tokCards = h => h.cards.contents.filter(c => c.suit === "jeton");
  // Card kind: flag first, image path fallback (never the localized name).
  const kindOf = c => {
    const k = c.flags?.[MOD]?.kesselKind ?? c.flags?.world?.kesselKind;
    if (k) return k;
    const img = c.faces?.[0]?.img ?? c.img ?? "";
    return /sylop/.test(img) ? "sylop" : /imposteur/.test(img) ? "imposteur" : "num";
  };
  // Shift-token identity comes from the image slug (jeton-01…jeton-16), never from the localized name.
  const tokenSlug = c => (c.faces?.[0]?.img ?? c.img ?? "").match(/jeton-\d{2}/)?.[0] ?? null;
  const famName = f => f === "sang" ? t("cards.fam.blood") : t("cards.fam.sand");
  const TOP = CONST.CARD_DRAW_MODES.TOP;
  const topOf = pile => pile.cards.contents.sort((a, b) => b.sort - a.sort)[0];

  let my = hands.find(h => uidOf(h) === game.user.id) ?? null;
  if (game.user.isGM) {
    const playable = hands.filter(h => { const u = uidOf(h); return u === game.user.id || String(u).startsWith("npc:") || game.users.get(u)?.isGM; });
    if (playable.length > 1) {
      my = await new Promise(res => new Dialog({ title: t("kessel.myHand.pickHandTitle"),
        content: `<p style="text-align:center;font-size:12px;opacity:.8">${t("kessel.myHand.pickHandHint")}</p>`,
        buttons: Object.fromEntries(playable.map((h, i) => [`b${i}`, { label: pname(h), callback: () => res(h) }])),
        close: () => res(null) }).render(true));
      if (!my) return;
    } else if (!my) my = playable[0] ?? null;
  }
  if (!my) { ui.notifications.warn(t("kessel.myHand.noHand")); return; }
  const uid = uidOf(my), me = pname(my);
  const others = () => hands.filter(h => uidOf(h) !== uid && gameCards(h).length);

  function preview(cs) {
    if (cs.length < 2) return t("kessel.myHand.prev.incomplete");
    const kinds = cs.map(kindOf);
    if (kinds[0] === "sylop" && kinds[1] === "sylop") return t("kessel.myHand.prev.pure");
    if (kinds.includes("sylop") && kinds.includes("imposteur")) return t("kessel.myHand.prev.sylopImp");
    if (kinds[0] === "imposteur" && kinds[1] === "imposteur") return t("kessel.myHand.prev.twoImp");
    if (kinds.includes("imposteur")) { const o = cs[kinds.indexOf("imposteur") ^ 1];
      return t("kessel.myHand.prev.impPlus", { n: o.value }); }
    if (kinds.includes("sylop")) { const o = cs[kinds.indexOf("sylop") ^ 1]; return t("kessel.myHand.prev.sylopPair", { n: o.value }); }
    const [a, b] = cs.map(c => c.value);
    return a === b ? t("kessel.myHand.prev.pair", { n: a }) : t("kessel.myHand.prev.value", { a, b, v: Math.abs(a - b) });
  }
  const cardTitle = c => { const k = kindOf(c), f = famName(c.suit);
    return k === "sylop" ? t("kessel.myHand.card.sylop", { fam: f }) : k === "imposteur" ? t("kessel.myHand.card.impostor", { fam: f }) : t("cards.kesselCard", { fam: f, n: c.value }); };
  async function keepOne(fam, def) {
    const cs = gameCards(my).filter(c => c.suit === fam);
    if (cs.length < 2) return;
    await new Promise(res => {
      new Dialog({ title: t("kessel.myHand.keepTitle", { fam: famName(fam) }),
        content: `<div style="display:flex;gap:10px;justify-content:center">${cs.map(c => `<div style="text-align:center"><img src="${c.faces[0].img}" width="110" title="${cardTitle(c)}"><br><b>${c.faces[0].name}</b></div>`).join("")}</div>`,
        buttons: Object.fromEntries(cs.map((c, i) => [`b${i}`, { label: t("kessel.myHand.keepBtn", { name: c.faces[0].name }), callback: async () => {
          const other = cs[i ^ 1];
          await my.pass(def, [other.id], { chatNotification: false });
          say(t("kessel.myHand.chat.discard", { name: me, card: other.name })); res();
        } }])),
        close: () => res(), render: autoHeight,
      }).render(true);
    });
  }
  async function drawFrom(src, fam) {
    const mods = modsGet();
    if (mods.embargo?.includes(uid)) { ui.notifications.warn(t("kessel.myHand.warn.embargoDraw")); return show(); }
    let s = statsOf(uid);
    const free = s.freeDraw > 0;
    if (!free && s.chips < 1) { ui.notifications.warn(t("kessel.myHand.warn.noChips")); return show(); }
    if (free) { s.freeDraw = 0; } else { s.chips--; s.invested++; }
    await setStatsOf(uid, s);
    const def = fam === "sang" ? defSang : defSable;
    if (src === "deck") {
      const deck = fam === "sang" ? deckSang : deckSable;
      if (!deck.availableCards.length) { ui.notifications.warn(t("kessel.myHand.warn.deckEmpty")); return show(); }
      const rig = foundry.utils.deepClone(deckSang.getFlag("world", "krig") ?? {});
      const rigged = rig[uid]?.[fam];
      const riggedCard = rigged ? deck.cards.get(rigged) : null;
      if (riggedCard && !riggedCard.drawn) {
        await deck.pass(my, [riggedCard.id], { chatNotification: false });
        delete rig[uid][fam];
        await deckSang.unsetFlag("world", "krig");
        await deckSang.setFlag("world", "krig", rig);
      } else {
        await my.draw(deck, 1, { how: CONST.CARD_DRAW_MODES.RANDOM, chatNotification: false });
      }
      say(t(free ? "kessel.myHand.chat.drawFree" : "kessel.myHand.chat.draw", { name: me, fam: famName(fam) }));
    } else {
      const top = topOf(def);
      if (!top) { ui.notifications.warn(t("kessel.myHand.warn.discardEmpty")); return show(); }
      await def.pass(my, [top.id], { chatNotification: false });
      say(t(free ? "kessel.myHand.chat.takeFree" : "kessel.myHand.chat.take", { name: me, card: top.name }));
    }
    await keepOne(fam, def);
    show();
  }
  function drawDialog() {
    const ts = topOf(defSang), tb = topOf(defSable);
    new Dialog({ title: t("kessel.myHand.draw.title"), content: `<div style="font-size:12px;text-align:center;opacity:.8">${t("kessel.myHand.draw.discards", { blood: ts ? ts.name : "—", sand: tb ? tb.name : "—" })}</div>`,
      buttons: {
        ds: { label: t("kessel.myHand.draw.deckBlood"), callback: () => drawFrom("deck", "sang") },
        fs: { label: t("kessel.myHand.draw.discardBlood"), callback: () => drawFrom("def", "sang") },
        db: { label: t("kessel.myHand.draw.deckSand"), callback: () => drawFrom("deck", "sable") },
        fb: { label: t("kessel.myHand.draw.discardSand"), callback: () => drawFrom("def", "sable") },
        c: { label: t("kessel.myHand.back"), callback: () => show() },
      }, render: autoHeight }, { width: 560 }).render(true);
  }

  // ---- target picker: returns [{uid,h,name}] or null; immunity checked by callers ----
  async function pickTarget(title, multi = false, onlyOthers = true) {
    const list = (onlyOthers ? others() : hands.filter(h => gameCards(h).length));
    if (!list.length) { ui.notifications.warn(t("kessel.myHand.noTarget")); return null; }
    return await new Promise(res => {
      const rows = list.map((h, i) => `<label style="display:block;margin:3px 0"><input type="${multi ? "checkbox" : "radio"}" name="tgt" value="${h.id}" ${!multi && i === 0 ? "checked" : ""}> ${pname(h)}</label>`).join("");
      new Dialog({ title, content: `<div style="font-size:13px">${rows}</div>`, buttons: {
        ok: { label: t("kessel.myHand.confirm"), callback: h => {
          const ids = [...h[0].querySelectorAll('input[name="tgt"]:checked')].map(e => e.value);
          res(ids.map(id => { const hh = game.cards.get(id); return { uid: uidOf(hh), h: hh, name: pname(hh) }; }));
        } },
        c: { label: t("common.cancel"), callback: () => res(null) },
      }, close: () => res(null) }).render(true);
    });
  }
  const immune = (mods, tg) => mods.immune?.includes(tg.uid);
  async function tax(tg, n, mods, label) {
    if (immune(mods, tg)) { say(t("kessel.myHand.chat.immuneTax", { name: tg.name, label })); return; }
    const s = statsOf(tg.uid); const paid = Math.min(n, s.chips);
    s.chips -= paid; s.invested += paid;
    await setStatsOf(tg.uid, s);
    say(t("kessel.myHand.chat.taxed", { name: tg.name, n: paid, label }));
  }

  async function playToken(tk) {
    const mods = modsGet();
    const slug = tokenSlug(tk);
    let note = "";
    switch (slug) {
      case "jeton-09": { const s = statsOf(uid); s.freeDraw = 1; await setStatsOf(uid, s); note = t("kessel.myHand.tok.freeDraw"); break; } // Pioche gratuite / Free Draw
      case "jeton-10": { const s = statsOf(uid); const r = Math.min(2, s.invested); s.chips += r; s.invested -= r; await setStatsOf(uid, s); note = t("kessel.myHand.tok.refund", { n: r }); break; } // Remboursement / Refund
      case "jeton-11": { const s = statsOf(uid); const r = Math.min(3, s.invested); s.chips += r; s.invested -= r; await setStatsOf(uid, s); note = t("kessel.myHand.tok.refund", { n: r }); break; } // Remboursement majoré / Major Refund
      case "jeton-07": { mods.immune = [...(mods.immune || []), uid]; await modsSet(mods); note = t("kessel.myHand.tok.immune"); break; } // Immunité / Immunity
      case "jeton-01": { mods.fraude = true; await modsSet(mods); note = t("kessel.myHand.tok.fraud"); break; } // Fraude majeure / Major Fraud
      case "jeton-06": { mods.deval = true; await modsSet(mods); note = t("kessel.myHand.tok.deval"); break; } // Dévaluation / Devaluation
      case "jeton-05": { mods.cook = true; await modsSet(mods); note = t("kessel.myHand.tok.cook"); break; } // Comptes truqués / Cooked Books
      case "jeton-04": { // Sabacc premier / Prime Sabacc
        const r = await (new Roll("2d6")).evaluate();
        await r.toMessage({ flavor: t("kessel.myHand.tok.primeFlavor", { name: me }), speaker: { alias: t("kessel.alias") } });
        const [d1, d2] = r.dice[0].results.map(v => v.result);
        const pick = await new Promise(res => new Dialog({ title: t("kessel.myHand.tok.primeTitle"), content: `<p style="text-align:center">${t("kessel.myHand.tok.primePick")}</p>`,
          buttons: { a: { label: String(d1), callback: () => res(d1) }, b: { label: String(d2), callback: () => res(d2) } }, close: () => res(d1) }).render(true));
        mods.prime = pick; await modsSet(mods); note = t("kessel.myHand.tok.primeNote", { n: pick }); break; }
      case "jeton-03": { // Embargo
        const tg = await pickTarget(t("kessel.myHand.tok.embargoTitle")); if (!tg) return show();
        const t0 = tg[0];
        if (immune(mods, t0)) { note = t("kessel.myHand.tok.immuneNote", { name: t0.name }); break; }
        mods.embargo = [...(mods.embargo || []), t0.uid]; await modsSet(mods); note = t("kessel.myHand.tok.embargoNote", { name: t0.name }); break; }
      case "jeton-13": { const label = t("cards.token.jeton-13.name"); for (const h of others()) await tax({ uid: uidOf(h), name: pname(h) }, 1, mods, label); break; } // Taxe générale / General Tax
      case "jeton-14": { const tg = await pickTarget(t("kessel.myHand.tok.taxTitle")); if (!tg) return show(); await tax(tg[0], 2, mods, t("cards.token.jeton-14.name")); break; } // Taxe ciblée / Targeted Tax
      case "jeton-15": { const tg = await pickTarget(t("kessel.myHand.tok.auditAllTitle"), true); if (!tg) return show(); for (const t0 of tg) await tax(t0, 2, mods, t("cards.token.jeton-15.name")); break; } // Audit général / General Audit
      case "jeton-16": { const tg = await pickTarget(t("kessel.myHand.tok.auditOneTitle")); if (!tg) return show(); await tax(tg[0], 3, mods, t("cards.token.jeton-16.name")); break; } // Audit ciblé / Targeted Audit
      case "jeton-12": { // Détournement / Embezzlement
        let got = 0;
        for (const h of others()) {
          const tu = uidOf(h);
          if (mods.immune?.includes(tu)) { say(t("kessel.myHand.tok.embezzleImmune", { name: pname(h) })); continue; }
          const s = statsOf(tu); if (s.chips > 0) { s.chips--; await setStatsOf(tu, s); got++; }
        }
        const s = statsOf(uid); s.chips += got; await setStatsOf(uid, s);
        note = t("kessel.myHand.tok.embezzleNote", { n: got }); break; }
      case "jeton-08": case "jeton-02": { // Épuisement / Exhaustion — Transaction directe / Direct Transaction
        const tokName = t(`cards.token.${slug}.name`);
        const tg = await pickTarget(t("kessel.myHand.tok.pickPlayerTitle", { token: tokName })); if (!tg) return show();
        const t0 = tg[0];
        if (immune(mods, t0)) { note = t("kessel.myHand.tok.immuneNote", { name: t0.name }); break; }
        if (game.user.isGM) {
          if (slug === "jeton-08") {
            const cs = gameCards(t0.h);
            for (const c of cs) await t0.h.pass(c.suit === "sang" ? defSang : defSable, [c.id], { chatNotification: false });
            await deckSang.deal([t0.h], 1, { how: TOP, chatNotification: false });
            await deckSable.deal([t0.h], 1, { how: TOP, chatNotification: false });
            note = t("kessel.myHand.tok.exhaustNote", { name: t0.name });
          } else {
            const mine = gameCards(my), theirs = gameCards(t0.h);
            await my.pass(t0.h, mine.map(c => c.id), { chatNotification: false });
            await t0.h.pass(my, theirs.map(c => c.id), { chatNotification: false });
            note = t("kessel.myHand.tok.swapNote", { a: me, b: t0.name });
          }
        } else {
          const p = pendGet(); p.push({ type: slug, by: me, byUid: uid, tgt: t0.name, tgtUid: t0.uid });
          await pendSet(p);
          note = t("kessel.myHand.tok.pendingNote", { token: tokName, name: t0.name });
        }
        break; }
      default: note = t("kessel.myHand.tok.manualNote");
    }
    await my.pass(tokPlayed, [tk.id], { chatNotification: false });
    say(`<div style="display:flex;gap:8px;align-items:center"><img src="${tk.faces[0].img}" width="46" style="border-radius:4px"><div>${t("kessel.myHand.chat.played", { name: me, token: tk.name })}<br><span style="font-size:12px">${(tk.description || "").replace(/<[^>]+>/g, "")} ${note}</span></div></div>`);
    show();
  }
  function tokenDialog() {
    const toks = tokCards(my);
    if (!toks.length) { ui.notifications.warn(t("kessel.myHand.warn.noTokens")); return show(); }
    const rows = toks.map((tk, i) => `<label style="display:flex;gap:8px;align-items:flex-start;margin:4px 0"><input type="radio" name="tok" value="${tk.id}" ${i === 0 ? "checked" : ""}><img src="${tk.faces[0].img}" width="40" style="border-radius:4px"><span><b>${tk.name}</b><br><span style="font-size:11px;opacity:.8">${(tk.description || "").replace(/<[^>]+>/g, "")}</span></span></label>`).join("");
    new Dialog({ title: t("kessel.myHand.tok.title"), content: `<div style="font-size:13px">${rows}</div>`,
      buttons: {
        ok: { label: t("kessel.myHand.tok.play"), callback: async (html) => {
          const id = html[0].querySelector('input[name="tok"]:checked')?.value;
          const tk = my.cards.get(id); if (!tk) return show();
          await playToken(tk);
        } },
        c: { label: t("kessel.myHand.back"), callback: () => show() },
      }, render: autoHeight }, { width: 480 }).render(true);
  }
  function show() {
    const cs = gameCards(my), s = statsOf(uid), toks = tokCards(my), mods = modsGet();
    const emb = mods.embargo?.includes(uid);
    const imgs = cs.length ? cs.map(c => `<img src="${c.faces[0].img}" width="120" title="${cardTitle(c)}" style="margin:2px">`).join("") : t("kessel.myHand.emptyHand");
    const tokImgs = toks.map(tk => `<img src="${tk.faces[0].img}" width="44" title="${tk.name}" style="border-radius:4px;margin:1px">`).join("") || `<i style='opacity:.6'>${t("kessel.myHand.none")}</i>`;
    const modLine = [mods.fraude && t("kessel.myHand.mod.fraud"), mods.deval && t("kessel.myHand.mod.deval"), mods.cook && t("kessel.myHand.mod.cook"), mods.prime && t("kessel.myHand.mod.prime", { n: mods.prime }), mods.immune?.includes(uid) && t("kessel.myHand.mod.immune")].filter(Boolean).join(" · ");
    new Dialog({ title: t("kessel.myHand.title", { name: me }), content: `<div style="font-size:13px;text-align:center">
        ${emb ? `<div style="background:#7a2222;border-radius:6px;padding:4px;margin-bottom:4px"><b>${t("kessel.myHand.embargoBanner")}</b></div>` : ""}
        <div style="display:flex;gap:10px;justify-content:center;align-items:center;padding:6px;background:#0003;border-radius:8px">${imgs}</div>
        <div style="margin:6px 0;font-size:15px"><b>${preview(cs)}</b></div>
        <div>${t("kessel.myHand.stats", { chips: s.chips, invested: s.invested })} ${s.freeDraw ? t("kessel.myHand.freeReady") : ""}</div>
        <div style="display:flex;gap:4px;justify-content:center;align-items:center;margin-top:4px">${t("kessel.myHand.shiftLabel")}&nbsp;${tokImgs}</div>
        ${modLine ? `<div style="font-size:11px;opacity:.8;margin-top:3px">${t("kessel.myHand.activeMods", { mods: modLine })}</div>` : ""}
        <hr><div style="font-size:11px;opacity:.7">${t("kessel.myHand.turnHint")}</div></div>`,
      buttons: {
        draw: { icon: '<i class="fas fa-plus"></i>', label: t("kessel.myHand.btn.draw"), callback: () => { if (modsGet().embargo?.includes(uid)) { ui.notifications.warn(t("kessel.myHand.warn.embargo")); return show(); } drawDialog(); } },
        tok: { icon: '<i class="fas fa-bolt"></i>', label: t("kessel.myHand.btn.token"), callback: () => tokenDialog() },
        stand: { icon: '<i class="fas fa-hand-paper"></i>', label: t("kessel.myHand.btn.stand"), callback: async () => {
          const m = modsGet();
          if (m.embargo?.includes(uid)) { m.embargo = m.embargo.filter(u => u !== uid); await modsSet(m); say(t("kessel.myHand.chat.standEmbargo", { name: me })); }
          else say(t("kessel.myHand.chat.stand", { name: me }));
        } },
        close: { icon: '<i class="fas fa-times"></i>', label: t("common.close") },
      }, default: "draw", render: autoHeight }, { width: 480 }).render(true);
  }
  show();
}
