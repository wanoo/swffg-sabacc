/** Kessel Sabacc — reveal: resolve Impostor dice, rank hands (lowest pair wins), apply the tax, pay out the pot. */
import { MOD, A, t, findCards, resetFlag } from "../util.mjs";

export default async function run(scope = {}) {
  if (!game.user.isGM) { ui.notifications.warn(t("common.gmOnly")); return; }
  const deckSang = findCards("kessel-deck-sang"), deckSable = findCards("kessel-deck-sable"),
        defSang = findCards("kessel-discard-sang"), defSable = findCards("kessel-discard-sable");
  const hands = game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
  if (!deckSang || !deckSable || !defSang || !defSable) { ui.notifications.error(t("kessel.err.noTable")); return; }
  const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
  const say = inner => ChatMessage.create({ speaker: { alias: t("kessel.alias") }, content: CARD(inner) });
  const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser");
  const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
  const allStats = () => foundry.utils.deepClone(deckSang.getFlag("world", "kstats") ?? {});
  const statsOf = uid => allStats()[uid] ?? { chips: 0, invested: 0, freeDraw: 0 };
  const setStatsOf = async (uid, s) => { const a = allStats(); a[uid] = s; await deckSang.setFlag("world", "kstats", a); };
  const modsGet = () => foundry.utils.deepClone(deckSang.getFlag("world", "kmods") ?? { immune: [], embargo: [] });
  const pendGet = () => foundry.utils.deepClone(deckSang.getFlag("world", "kpending") ?? []);
  const pendSet = p => deckSang.setFlag("world", "kpending", p);
  const gameCards = h => h.cards.contents.filter(c => c.suit !== "jeton");
  // Card kind: flag first, image path fallback (never the localized name).
  const kindOf = c => {
    const k = c.flags?.[MOD]?.kesselKind ?? c.flags?.world?.kesselKind;
    if (k) return k;
    const img = c.faces?.[0]?.img ?? c.img ?? "";
    return /sylop/.test(img) ? "sylop" : /imposteur/.test(img) ? "imposteur" : "num";
  };
  const auto = modsGet();
  const pend = pendGet();
  const mods = await new Promise(res => {
    new Dialog({ title: t("kessel.reveal.title"), content: `<div style="font-size:13px">
      ${pend.length ? `<div style="background:#7a2222;border-radius:6px;padding:4px;margin-bottom:6px">${t("kessel.reveal.pendingWarn", { n: pend.length })}</div>` : ""}
      <p style="opacity:.8">${t("kessel.reveal.modsDetected")}</p>
      <label><input type="checkbox" id="fraude" ${auto.fraude ? "checked" : ""}> ${t("kessel.reveal.optFraud")}</label><br>
      <label><input type="checkbox" id="deval" ${auto.deval ? "checked" : ""}> ${t("kessel.reveal.optDeval")}</label><br>
      <label><input type="checkbox" id="cook" ${auto.cook ? "checked" : ""}> ${t("kessel.reveal.optCook")}</label><br>
      <label>${t("kessel.reveal.optPrime")} <input id="prime" type="number" min="1" max="6" style="width:50px" value="${auto.prime || ""}"></label></div>`,
      buttons: { ok: { label: t("kessel.reveal.go"), callback: h => res({
        fraude: h[0].querySelector("#fraude").checked, deval: h[0].querySelector("#deval").checked,
        cook: h[0].querySelector("#cook").checked, prime: +h[0].querySelector("#prime").value || null }) },
        c: { label: t("common.cancel"), callback: () => res(null) } }, close: () => res(null) }).render(true);
  });
  if (!mods) return;

  const evald = [];
  for (const h of hands) {
    const cs = gameCards(h); if (cs.length !== 2) continue;
    const name = pname(h), uid = uidOf(h);
    let sylops = 0, nums = [];
    for (const c of cs) {
      const k = kindOf(c);
      if (k === "sylop") sylops++;
      else if (k === "imposteur") {
        if (mods.fraude) { nums.push(6); say(t("kessel.reveal.chat.impFraud", { name })); }
        else {
          const r = await (new Roll("2d6")).evaluate();
          await r.toMessage({ flavor: t("kessel.reveal.impFlavor", { name }), speaker: { alias: t("kessel.alias") } });
          const [d1, d2] = r.dice[0].results.map(v => v.result);
          const pick = await new Promise(res => {
            new Dialog({ title: t("kessel.reveal.impTitle", { name }), content: `<p style="text-align:center">${t("kessel.reveal.impPick", { name })}</p>`,
              buttons: { a: { label: String(d1), callback: () => res(d1) }, b: { label: String(d2), callback: () => res(d2) } }, close: () => res(d1) }).render(true);
          });
          nums.push(pick);
          say(t("kessel.reveal.chat.impResult", { name, n: pick, d1, d2 }));
        }
      } else nums.push(c.value);
    }
    let e;
    if (sylops === 2) e = { tier: 0, label: t("kessel.reveal.lab.pure"), v: 0 };
    else if (sylops === 1) {
      if (mods.deval) { const d = Math.abs(0 - nums[0]); e = { tier: 2, label: t("kessel.reveal.lab.sylopDeval", { n: d }), v: d }; }
      else e = { tier: 1, label: t("kessel.reveal.lab.sylopPair", { n: nums[0] }), v: nums[0] };
    }
    else if (nums[0] === nums[1]) e = { tier: 1, label: t("kessel.reveal.lab.pair", { n: nums[0] }), v: nums[0] };
    else { const d = Math.abs(nums[0] - nums[1]); e = { tier: 2, label: t("kessel.reveal.lab.value", { v: d, a: nums[0], b: nums[1] }), v: d }; }
    evald.push({ h, cs, name, uid, e });
  }
  if (!evald.length) { ui.notifications.warn(t("kessel.reveal.noHands")); return; }

  const pairCmp = (a, b) => mods.prime ? Math.abs(a - mods.prime) - Math.abs(b - mods.prime) : mods.cook ? b - a : a - b;
  const cmp = (x, y) => {
    const ta = (mods.cook && x.e.tier === 0) ? 1 : x.e.tier, tb = (mods.cook && y.e.tier === 0) ? 1 : y.e.tier;
    if (ta !== tb) return ta - tb;
    if (ta === 0) return 0;
    if (ta === 1) return pairCmp(x.e.tier === 0 ? 0 : x.e.v, y.e.tier === 0 ? 0 : y.e.v);
    return mods.cook ? y.e.v - x.e.v : x.e.v - y.e.v;
  };
  evald.sort(cmp);
  const winners = evald.filter(x => cmp(x, evald[0]) === 0);

  const rows = []; const pot = deckSang.getFlag("world", "pot") || 0;
  for (const x of evald) {
    const win = winners.includes(x);
    const s = statsOf(x.uid);
    let delta;
    if (win) { delta = +s.invested; s.chips += s.invested; }
    else if (x.e.tier <= 1) { delta = -1; s.chips = Math.max(0, s.chips - 1); }
    else { delta = -x.e.v; s.chips = Math.max(0, s.chips - x.e.v); }
    s.invested = 0; s.freeDraw = 0;
    await setStatsOf(x.uid, s);
    const elim = s.chips === 0 && !win;
    rows.push(`<div style="margin:5px 0;padding:5px 7px;border-radius:6px;${win ? "background:#c9a54a22;border:1px solid #c9a54a" : "background:#0003"}">
      <div style="display:flex;justify-content:space-between;gap:6px;align-items:center"><b style="white-space:nowrap">${win ? "🏆 " : ""}${x.name}</b><span style="font-size:12px;white-space:nowrap">${win ? t("kessel.reveal.rowWin", { n: delta }) : t("kessel.reveal.rowTax", { n: -delta })} → <b>${s.chips}</b> 💰${elim ? ` <span style="color:#e8626d">${t("kessel.reveal.eliminated")}</span>` : ""}</span></div>
      <div style="display:flex;align-items:center;gap:6px;margin-top:2px">${x.cs.map(c => `<img src="${c.faces[0].img}" width="44" style="border-radius:4px">`).join("")}<span style="font-size:12px"><b>${x.e.label}</b></span></div></div>`);
  }
  try {
    if (typeof Sequence !== "undefined") {
      const r = canvas.dimensions.sceneRect, c = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      const bestE = evald[0].e;
      const seq = new Sequence();
      if (bestE.tier <= 1) {
        seq.effect().file("jb2a.shimmer.01").atLocation(c).scale(2.6).fadeIn(250).fadeOut(500).duration(2500);
        seq.effect().file("jb2a.twinkling_stars.points06").atLocation(c).scale(2.4).duration(3200).fadeOut(800).delay(300);
      }
      seq.effect().file("jb2a.divine_smite.caster.blueyellow").atLocation(c).scale(3).delay(400);
      seq.effect().file("jb2a.swirling_sparkles.01").atLocation(c).scale(2.6).duration(3500).fadeOut(900).delay(600);
      seq.sound().file(`${A}kessel/victoire-sabacc.wav`).volume(0.5).delay(400);
      seq.play();
    }
  } catch (e) { console.warn("Sabacc FX", e); }
  await resetFlag(deckSang, "world", "kmods", { immune: [], embargo: [] });
  await pendSet([]);
  const ks = allStats();
  const alive = hands.filter(h => ks[uidOf(h)]?.chips > 0);
  let potNote = "";
  if (alive.length === 1 && pot > 0) {
    const wu = uidOf(alive[0]);
    const wa = String(wu).startsWith("npc:") ? null : game.users.get(wu)?.character;
    if (wa) { const cur = foundry.utils.getProperty(wa, "system.stats.credits.value") ?? 0;
      await wa.update({ "system.stats.credits.value": cur + pot });
      await deckSang.setFlag("world", "pot", 0);
      potNote = ` ${t("kessel.reveal.chat.credited", { name: wa.name, from: cur, to: cur + pot })}`; }
    else potNote = ` ${t("kessel.reveal.chat.manualPay")}`;
  }
  say(`<h3 style="margin:.1em 0;color:#c9a54a">${t("kessel.reveal.chat.title")}</h3>${rows.join("")}
    <div style="margin-top:5px">${winners.length > 1 ? t("kessel.reveal.chat.tie", { names: winners.map(w => w.name).join(" & ") }) : t("kessel.reveal.chat.win", { name: winners[0].name, label: winners[0].e.label })}</div>
    ${alive.length === 1 ? `<div style="margin-top:4px;font-size:15px">${t("kessel.reveal.chat.gameWin", { name: pname(alive[0]), pot })}${potNote}</div>` : `<div style="font-size:11px;opacity:.7;margin-top:3px">${t("kessel.reveal.chat.nextRound")}</div>`}`);
}
