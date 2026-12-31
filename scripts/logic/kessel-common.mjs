/** Kessel Sabacc — what every Kessel window shares: the table's stacks, chips, shift-token effects, chat. */
import { MOD, t, findCards } from "../util.mjs";
import { setStackFlag } from "../net.mjs";

export const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#241a12,#0f0a06);color:#e8e2d0">${inner}</div>`;
export const say = inner => ChatMessage.create({ speaker: { alias: t("kessel.alias") }, content: CARD(inner) });
export const kesselHands = () => game.cards.filter(c => c.flags?.[MOD]?.role === "kessel-hand" || c.getFlag("world", "kessel") === "hand");
export const uidOf = h => h.flags?.[MOD]?.userId ?? h.getFlag("world", "kesselUser") ?? h.getFlag("world", "sabaccUser");
export const pname = h => { const u = String(uidOf(h) ?? ""); return u.startsWith("npc:") ? u.split(":")[1] : (game.users.get(u)?.name ?? h.name); };
export const gameCards = h => h.cards.contents.filter(c => c.suit !== "jeton");
export const tokCards = h => h.cards.contents.filter(c => c.suit === "jeton");
export const famName = f => f === "sang" ? t("cards.fam.blood") : t("cards.fam.sand");
/** Card kind: flag first, image path fallback (never the localized name). */
export const kindOf = c => {
  const k = c.flags?.[MOD]?.kesselKind ?? c.flags?.world?.kesselKind;
  if (k) return k;
  const img = c.faces?.[0]?.img ?? c.img ?? "";
  return /sylop/.test(img) ? "sylop" : /imposteur/.test(img) ? "imposteur" : "num";
};

/** The Kessel table, or null (with a notification) when the content is not installed. */
export function kesselTable() {
  const deckSang = findCards("kessel-deck-sang"), deckSable = findCards("kessel-deck-sable"),
        defSang = findCards("kessel-discard-sang"), defSable = findCards("kessel-discard-sable");
  if (!deckSang || !deckSable || !defSang || !defSable) { ui.notifications.error(t("kessel.err.noTable")); return null; }
  const allStats = () => foundry.utils.deepClone(deckSang.getFlag("world", "kstats") ?? {});
  return {
    deckSang, deckSable, defSang, defSable, hands: kesselHands(), allStats,
    statsOf: u => allStats()[u] ?? { chips: 0, invested: 0, freeDraw: 0 },
    // one player's entry only: writing the whole table would undo what another player just spent
    setStatsOf: (u, s) => setStackFlag(deckSang, "world", `kstats.${u}`, s),
    modsGet: () => foundry.utils.deepClone(deckSang.getFlag("world", "kmods") ?? { immune: [], embargo: [] }),
    modsSet: m => setStackFlag(deckSang, "world", "kmods", m),
  };
}
