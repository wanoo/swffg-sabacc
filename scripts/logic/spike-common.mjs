/** Corellian Spike — what every Spike window shares: the table's stacks and chat. */
import { MOD, t, findCards } from "../util.mjs";

export const CARD = inner => `<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#141a28,#0a0e16);color:#e8e2d0">${inner}</div>`;
export const say = inner => ChatMessage.create({ speaker: { alias: t("spike.chat.alias") }, content: CARD(inner) });
export const ownerName = h => { const uid = h.getFlag(MOD, "userId"); return String(uid).startsWith("npc:") ? String(uid).split(":")[1] : (game.users.get(uid)?.name ?? h.name); };

/** The Spike table, or null (with a notification) when the content is not installed. */
export function spikeTable() {
  const deck = findCards("spike-deck"), discard = findCards("spike-discard");
  if (!deck || !discard) { ui.notifications.error(t("spike.warn.noTable")); return null; }
  return { deck, discard, hands: game.cards.filter(c => c.flags?.[MOD]?.role === "spike-hand") };
}
