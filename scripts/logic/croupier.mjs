/** The Dealer (GM only) — sees every hand at both tables (Kessel + Corellian Spike), rigs draws and swaps cards; all traces are GM whispers. */
import { MOD, t, findCards, autoHeight, resetFlag } from "../util.mjs";

export default async function run(scope = {}) {
  if (!game.user.isGM) { ui.notifications.warn(t("common.gmOnly")); return; }
  // ---- the two tables ----
  const kDeckSang = findCards("kessel-deck-sang"), kDeckSable = findCards("kessel-deck-sable"),
        kDefSang = findCards("kessel-discard-sang"), kDefSable = findCards("kessel-discard-sable");
  const kHands = game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
  const sDeck = findCards("spike-deck");
  const sDef = findCards("spike-discard");
  const sHands = game.cards.filter(c => c.flags?.[MOD]?.role === "spike-hand" || c.getFlag("world", "sabacc") === "hand");
  if (!kDeckSang && !sDeck) { ui.notifications.error(t("croupier.noTable")); return; }
  const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
  const gmWhisper = game.users.filter(u => u.isGM).map(u => u.id);
  const psst = txt => ChatMessage.create({ whisper: gmWhisper, speaker: { alias: t("croupier.alias") }, content: CARD(txt) });
  const isKesselHand = h => h.flags?.[MOD]?.role === "kessel-hand" || !!h.getFlag("world", "kessel");
  const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser") ?? h.getFlag("world", "sabaccUser");
  const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
  // Card kind: flag first, image path fallback (never the localized name).
  const kindOf = c => {
    const k = c.flags?.[MOD]?.kesselKind ?? c.flags?.world?.kesselKind;
    if (k) return k;
    const img = c.faces?.[0]?.img ?? c.img ?? "";
    return /sylop/.test(img) ? "sylop" : /imposteur/.test(img) ? "imposteur" : "num";
  };
  const famName = f => f === "sang" ? t("cards.fam.blood") : t("cards.fam.sand");
  const gCards = h => h.cards.contents.filter(c => c.suit !== "jeton");

  function prevK(cs) {
    if (cs.length < 2) return "—";
    const kinds = cs.map(kindOf);
    if (kinds[0] === "sylop" && kinds[1] === "sylop") return t("croupier.prev.pure");
    if (kinds.includes("imposteur")) return t("croupier.prev.imp");
    if (kinds.includes("sylop")) { const o = cs[kinds.indexOf("sylop") ^ 1]; return t("croupier.prev.sylopPair", { n: o.value }); }
    const [a, b] = cs.map(c => c.value);
    return a === b ? t("croupier.prev.pair", { n: a }) : t("croupier.prev.value", { n: Math.abs(a - b) });
  }
  function prevS(cs) {
    if (!cs.length) return "—";
    const sum = cs.reduce((s, c) => s + (c.value ?? 0), 0);
    const sylops = cs.filter(c => c.suit === "sylop").length;
    if (cs.length === 2 && sylops === 2) return t("croupier.prev.pure");
    if (sum === 0) return t("croupier.prev.sabaccN", { n: cs.length });
    return t("croupier.prev.sum", { sum: `${sum > 0 ? "+" : ""}${sum}`, n: cs.length });
  }

  // ---- generic rigging ----
  async function pickCard(title, deck, width = 64) {
    const avail = deck.cards.contents.filter(c => !c.drawn).sort((a, b) => ((a.value ?? 0) - (b.value ?? 0)) || a.name.localeCompare(b.name));
    return await new Promise(res => new Dialog({ title,
      content: `<div style="max-height:52vh;overflow:auto;text-align:center">${avail.map(c => `<label style="display:inline-block;margin:3px;cursor:pointer"><input type="radio" name="pc" value="${c.id}" style="display:block;margin:0 auto"><img src="${c.faces[0].img}" width="${width}" style="border-radius:4px"></label>`).join("")}</div>`,
      buttons: { ok: { label: t("croupier.confirm"), callback: x => res(x[0].querySelector('input[name="pc"]:checked')?.value) }, c: { label: t("common.cancel"), callback: () => res(null) } },
      close: () => res(null) }, { width: 600 }).render(true));
  }
  async function setRig(flagDeck, flagKey, uid, entry, deck, fam) {
    const cid = await pickCard(fam ? t("croupier.rig.titleFam", { fam: famName(fam), name: entry }) : t("croupier.rig.title", { name: entry }), deck, fam ? 52 : 56);
    if (!cid) return show();
    const rig = foundry.utils.deepClone(flagDeck.getFlag("world", flagKey) ?? {});
    if (fam) rig[uid] = { ...(rig[uid] || {}), [fam]: cid };
    else rig[uid] = cid;
    await resetFlag(flagDeck, "world", flagKey, rig);
    psst(fam ? t("croupier.rig.doneFam", { fam: famName(fam), name: entry, card: deck.cards.get(cid).name }) : t("croupier.rig.done", { name: entry, card: deck.cards.get(cid).name }));
    show();
  }
  async function rigK(h) {
    const fam = await new Promise(res => new Dialog({ title: t("croupier.rig.pickFamTitle", { name: pname(h) }), content: t("croupier.rig.pickFam"),
      buttons: { s: { label: t("cards.fam.blood"), callback: () => res("sang") }, b: { label: t("cards.fam.sand"), callback: () => res("sable") } }, close: () => res(null) }).render(true));
    if (!fam) return show();
    await setRig(kDeckSang, "krig", uidOf(h), pname(h), fam === "sang" ? kDeckSang : kDeckSable, fam);
  }
  const rigS = h => setRig(sDeck, "srig", uidOf(h), pname(h), sDeck, null);

  async function swap(h, label) {
    const cs = gCards(h);
    if (!cs.length) return show();
    const oldId = await new Promise(res => new Dialog({ title: t("croupier.swap.removeTitle", { name: label }),
      content: `<div style="text-align:center">${cs.map(c => `<label style="display:inline-block;margin:4px"><input type="radio" name="oc" value="${c.id}" style="display:block;margin:0 auto"><img src="${c.faces[0].img}" width="72" style="border-radius:5px"></label>`).join("")}</div>`,
      buttons: { ok: { label: t("croupier.swap.next"), callback: x => res(x[0].querySelector('input[name="oc"]:checked')?.value) }, c: { label: t("common.cancel"), callback: () => res(null) } }, close: () => res(null) }).render(true));
    if (!oldId) return show();
    const oldC = h.cards.get(oldId);
    const isKessel = isKesselHand(h);
    const deck = isKessel ? (oldC.suit === "sang" ? kDeckSang : kDeckSable) : sDeck;
    const def = isKessel ? (oldC.suit === "sang" ? kDefSang : kDefSable) : sDef;
    const newId = await pickCard(t("croupier.swap.replaceTitle"), deck, 56);
    if (!newId) return show();
    await deck.pass(h, [newId], { chatNotification: false });
    let disposed = t("croupier.swap.toDeck");
    try { await h.pass(deck, [oldId], { chatNotification: false }); }
    catch (e) { await h.pass(def, [oldId], { chatNotification: false }); disposed = t("croupier.swap.toDiscard"); }
    psst(t("croupier.swap.done", { name: label, old: oldC.name, new: deck.cards.get(newId).name, where: disposed }));
    show();
  }

  function section(title, handList, prev, rigFlagDeck, rigKey) {
    const rig = rigFlagDeck?.getFlag("world", rigKey) ?? {};
    const rows = handList.map(h => {
      const label = pname(h);
      const uid = uidOf(h);
      const cs = gCards(h);
      const imgs = cs.map(c => `<img src="${c.faces[0].img}" width="42" title="${c.faces[0].name}${c.suit && c.suit !== "jeton" ? " (" + c.suit + ")" : ""}" style="border-radius:4px;margin:1px">`).join("") || `<i style='opacity:.5'>${t("croupier.empty")}</i>`;
      const r = rig[uid];
      const rigTxt = !r ? "" : typeof r === "string"
        ? `🎩→${rigFlagDeck.cards.get(r)?.name ?? "?"}`
        : Object.entries(r).map(([f, id]) => { const d = f === "sang" ? kDeckSang : kDeckSable; return `🎩${famName(f)}→${d.cards.get(id)?.name ?? "?"}`; }).join(" ");
      return `<div style="display:flex;align-items:center;gap:8px;margin:4px 0;padding:4px 6px;background:#0003;border-radius:6px">
        <div style="min-width:78px"><b>${label}</b></div>
        <div style="display:flex;flex-wrap:wrap;max-width:190px">${imgs}</div>
        <div style="flex:1;font-size:12px"><b>${prev(cs)}</b>${rigTxt ? `<br><span style="color:#e8626d;font-size:11px">${rigTxt}</span>` : ""}</div>
        <div style="display:flex;flex-direction:column;gap:2px">
          <button class="rg" data-id="${h.id}" style="font-size:11px;white-space:nowrap">${t("croupier.btn.rig")}</button>
          <button class="sw" data-id="${h.id}" style="font-size:11px;white-space:nowrap">${t("croupier.btn.swap")}</button>
        </div></div>`;
    }).join("");
    return `<h3 style="margin:6px 0 2px;border-bottom:1px solid #c9a54a55">${title}</h3>${rows}`;
  }

  function show() {
    let content = `<div style="font-size:13px">`;
    if (kDeckSang) content += section(t("croupier.section.kessel"), kHands, prevK, kDeckSang, "krig");
    if (sDeck) content += section(t("croupier.section.spike"), sHands, prevS, sDeck, "srig");
    content += `<div style="font-size:11px;opacity:.7;text-align:center;margin-top:6px">${t("croupier.hint")}</div></div>`;
    new Dialog({ title: t("croupier.title"), content,
      buttons: { close: { label: t("common.close") } },
      render: (html) => {
        autoHeight(html);
        html[0].querySelectorAll(".rg").forEach(b => b.addEventListener("click", ev => {
          const h = game.cards.get(ev.currentTarget.dataset.id);
          isKesselHand(h) ? rigK(h) : rigS(h);
        }));
        html[0].querySelectorAll(".sw").forEach(b => b.addEventListener("click", ev => {
          const h = game.cards.get(ev.currentTarget.dataset.id);
          swap(h, pname(h));
        }));
      } }, { width: 560 }).render(true);
  }
  show();
}
