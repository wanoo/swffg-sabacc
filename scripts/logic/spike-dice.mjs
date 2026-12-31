// Corellian Spike — end-of-turn Spike dice (2d6): on doubles, every hand is tossed and redrawn.
import { MOD, t } from "../util.mjs";
import { say, ownerName, spikeTable } from "./spike-common.mjs";

export default async function run(scope = {}) {
  if(!game.user.isGM){ ui.notifications.warn(t("common.gmOnly")); return; }
  const T = spikeTable(); if (!T) return;
  const { deck, discard, hands } = T;
  const r = await (new Roll("2d6")).evaluate();
  const [a,b] = r.dice[0].results.map(x=>x.result);
  await r.toMessage({flavor:t("spike.dice.flavor"), speaker:{alias:t("spike.chat.alias")}});
  if(a===b){
    const det = [];
    for(const h of hands){
      const n = h.cards.size; if(!n) continue;
      await h.pass(discard, h.cards.map(c=>c.id), {chatNotification:false});
      const take = Math.min(n, deck.availableCards.length);
      if(take) await h.draw(deck, take, {how:CONST.CARD_DRAW_MODES.RANDOM, chatNotification:false});
      det.push(`${ownerName(h)} (${take})`);
    }
    say(`<h3 style="margin:.1em 0;color:#7fd6e8">${t("spike.dice.spikeTitle",{n:a})}</h3>
      <div>${t("spike.dice.spikeBody")}</div>
      <div style="margin-top:3px"><b>${det.join(" · ")||"—"}</b></div>`);
  } else {
    say(t("spike.dice.noDouble",{a, b}));
  }
}
