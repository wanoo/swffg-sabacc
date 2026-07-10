/** Kessel Sabacc — chips & pot overview: player chips, pending GM effects, manual GM corrections. */
import { MOD, t, findCards, autoHeight } from "../util.mjs";

export default async function run(scope = {}) {
  const deckSang = findCards("kessel-deck-sang"), deckSable = findCards("kessel-deck-sable"),
        defSang = findCards("kessel-discard-sang"), defSable = findCards("kessel-discard-sable");
  const hands = game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
  if (!deckSang || !deckSable || !defSang || !defSable) { ui.notifications.error(t("kessel.err.noTable")); return; }
  const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
  const say = inner => ChatMessage.create({ speaker: { alias: t("kessel.alias") }, content: CARD(inner) });
  const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser");
  const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
  const handOf = uid => hands.find(h => uidOf(h) === uid);
  const allStats = () => foundry.utils.deepClone(deckSang.getFlag("world", "kstats") ?? {});
  const statsOf = uid => allStats()[uid] ?? { chips: 0, invested: 0, freeDraw: 0 };
  const setStatsOf = async (uid, s) => { const a = allStats(); a[uid] = s; await deckSang.setFlag("world", "kstats", a); };
  const pendGet = () => foundry.utils.deepClone(deckSang.getFlag("world", "kpending") ?? []);
  const pendSet = p => deckSang.setFlag("world", "kpending", p);
  const gameCards = h => h.cards.contents.filter(c => c.suit !== "jeton");
  const tokCards = h => h.cards.contents.filter(c => c.suit === "jeton");
  const TOP = CONST.CARD_DRAW_MODES.TOP;
  const gm = game.user.isGM;
  // Pending entries store the token slug (jeton-NN); legacy entries may still hold the old FR name.
  const isExhaust = e => e.type === "jeton-08" || e.type === "Épuisement";
  const isSwap = e => e.type === "jeton-02" || e.type === "Transaction directe";
  const pendLabel = e => /^jeton-\d{2}$/.test(e.type) ? t(`cards.token.${e.type}.name`) : e.type;

  async function applyPending(i) {
    const p = pendGet(); const eff = p[i]; if (!eff) return;
    const th = handOf(eff.tgtUid), bh = handOf(eff.byUid);
    if (isExhaust(eff) && th) {
      const cs = gameCards(th);
      for (const c of cs) await th.pass(c.suit === "sang" ? defSang : defSable, [c.id], { chatNotification: false });
      await deckSang.deal([th], 1, { how: TOP, chatNotification: false });
      await deckSable.deal([th], 1, { how: TOP, chatNotification: false });
      say(t("kessel.pot.chat.applyExhaust", { name: eff.tgt }));
    } else if (isSwap(eff) && th && bh) {
      const mine = gameCards(bh), theirs = gameCards(th);
      await bh.pass(th, mine.map(c => c.id), { chatNotification: false });
      await th.pass(bh, theirs.map(c => c.id), { chatNotification: false });
      say(t("kessel.pot.chat.applySwap", { a: eff.by, b: eff.tgt }));
    }
    p.splice(i, 1); await pendSet(p);
    show();
  }
  function show() {
    const pot = deckSang.getFlag("world", "pot") || 0;
    const pend = pendGet();
    const rows = hands.map(h => {
      const uid = uidOf(h), s = statsOf(uid), u = game.users.get(uid);
      return `<tr><td style="padding:3px 8px"><b>${pname(h)}</b> ${u?.active ? "🟢" : ""}</td>
        <td style="text-align:center">💰 <b>${s.chips}</b></td><td style="text-align:center;opacity:.8">${t("kessel.pot.invested", { n: s.invested })}</td>
        <td style="text-align:center;opacity:.8">⚡ ${tokCards(h).length}</td>
        ${gm ? `<td><button class="pm" data-uid="${uid}" data-d="-1" style="width:26px">−</button><button class="pm" data-uid="${uid}" data-d="1" style="width:26px">+</button></td>` : ""}</tr>`;
    }).join("");
    const pendRows = pend.map((e, i) => `<div style="display:flex;align-items:center;gap:6px;margin:2px 0"><span style="flex:1">${t("kessel.pot.pending", { type: pendLabel(e), by: e.by, tgt: e.tgt })}</span>${gm ? `<button class="ap" data-i="${i}" style="font-size:11px">${t("kessel.pot.apply")}</button><button class="rm" data-i="${i}" style="font-size:11px">✕</button>` : ""}</div>`).join("");
    const content = `<div style="font-size:13px;text-align:center">
      <div style="margin:4px 0;font-size:15px">${t("kessel.pot.potLine", { n: pot })} ${gm ? `<button id="editpot" style="font-size:11px">${t("kessel.pot.edit")}</button>` : ""}</div>
      <table style="width:100%;border-collapse:collapse">${rows}</table>
      ${pend.length ? `<hr><div style="text-align:left">${pendRows}</div>` : ""}
      <div style="font-size:11px;opacity:.7;margin-top:4px">${t("kessel.pot.hint")} ${gm ? t("kessel.pot.hintGm") : ""}</div></div>`;
    new Dialog({ title: t("kessel.pot.title"), content, buttons: { close: { label: t("common.close") } },
      render: (html) => {
        autoHeight(html);
        html[0].querySelectorAll(".pm").forEach(b => b.addEventListener("click", async ev => {
          const uid = ev.currentTarget.dataset.uid; const s = statsOf(uid);
          s.chips = Math.max(0, s.chips + (+ev.currentTarget.dataset.d));
          await setStatsOf(uid, s);
          say(t("kessel.pot.chat.adjust", { name: pname(handOf(uid)), n: s.chips }));
          show();
        }));
        html[0].querySelectorAll(".ap").forEach(b => b.addEventListener("click", ev => applyPending(+ev.currentTarget.dataset.i)));
        html[0].querySelectorAll(".rm").forEach(b => b.addEventListener("click", async ev => {
          const p = pendGet(); p.splice(+ev.currentTarget.dataset.i, 1); await pendSet(p); show();
        }));
        html[0].querySelector("#editpot")?.addEventListener("click", async () => {
          const v = await Dialog.prompt({ title: t("kessel.pot.editTitle"), content: `<input id="p" type="number" value="${pot}">`, callback: h => +h[0].querySelector("#p").value, rejectClose: false });
          if (v !== null && v !== undefined) { await deckSang.setFlag("world", "pot", v); say(t("kessel.pot.chat.potSet", { n: v })); show(); }
        });
      } }, { width: 460 }).render(true);
  }
  show();
}
