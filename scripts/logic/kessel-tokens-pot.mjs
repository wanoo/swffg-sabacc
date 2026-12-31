/** Kessel Sabacc — chips & pot overview: player chips, pending GM effects, manual GM corrections. */
import { t, openDialog } from "../util.mjs";
import { say, uidOf, pname, tokCards, kesselTable } from "./kessel-common.mjs";

export default async function run(scope = {}) {
  const T = kesselTable(); if (!T) return;
  const { deckSang, hands, statsOf, setStatsOf } = T;
  const handOf = uid => hands.find(h => uidOf(h) === uid);
  const gm = game.user.isGM;
  let dlg = null;

  function show() {
    const pot = deckSang.getFlag("world", "pot") || 0;
    const rows = hands.map(h => {
      const uid = uidOf(h), s = statsOf(uid), u = game.users.get(uid);
      return `<tr><td style="padding:3px 8px"><b>${pname(h)}</b> ${u?.active ? "🟢" : ""}</td>
        <td style="text-align:center">💰 <b>${s.chips}</b></td><td style="text-align:center;opacity:.8">${t("kessel.pot.invested", { n: s.invested })}</td>
        <td style="text-align:center;opacity:.8">⚡ ${tokCards(h).length}</td>
        ${gm ? `<td><button type="button" class="pm" data-uid="${uid}" data-d="-1" style="width:26px">−</button><button type="button" class="pm" data-uid="${uid}" data-d="1" style="width:26px">+</button></td>` : ""}</tr>`;
    }).join("");
    const content = `<div style="font-size:13px;text-align:center">
      <div style="margin:4px 0;font-size:15px">${t("kessel.pot.potLine", { n: pot })} ${gm ? `<button type="button" id="editpot" style="font-size:11px">${t("kessel.pot.edit")}</button>` : ""}</div>
      <table style="width:100%;border-collapse:collapse">${rows}</table>
      <div style="font-size:11px;opacity:.7;margin-top:4px">${t("kessel.pot.hint")} ${gm ? t("kessel.pot.hintGm") : ""}</div></div>`;
    dlg?.close();   // one window: every change redraws it
    dlg = openDialog({ title: t("kessel.pot.title"), content, buttons: { close: { label: t("common.close") } },
      render: (html) => {
        html[0].querySelectorAll(".pm").forEach(b => b.addEventListener("click", async ev => {
          const uid = ev.currentTarget.dataset.uid; const s = statsOf(uid);
          s.chips = Math.max(0, s.chips + (+ev.currentTarget.dataset.d));
          await setStatsOf(uid, s);
          say(t("kessel.pot.chat.adjust", { name: pname(handOf(uid)), n: s.chips }));
          show();
        }));
        html[0].querySelector("#editpot")?.addEventListener("click", async () => {
          const v = await new Promise(res => openDialog({ title: t("kessel.pot.editTitle"), content: `<input id="p" type="number" value="${pot}">`,
            buttons: { ok: { label: t("kessel.myHand.confirm"), callback: h => res(+h[0].querySelector("#p").value) } }, default: "ok", close: () => res(null) }));
          if (v !== null && v !== undefined) { await deckSang.setFlag("world", "pot", v); say(t("kessel.pot.chat.potSet", { n: v })); show(); }
        });
      } }, { width: 460 });
  }
  show();
}
