// Corellian Spike — new round: pick players/NPCs, take buy-ins, recall + shuffle + deal 2 cards each.
import { MOD, A, t, openDialog } from "../util.mjs";
import { say, ownerName, spikeTable } from "./spike-common.mjs";

export default async function run(scope = {}) {
  if(!game.user.isGM){ ui.notifications.warn(t("common.gmOnly")); return; }
  const T = spikeTable(); if (!T) return;
  const { deck, discard, hands } = T;
  const rows = hands.map(h=>{
    const uid = h.getFlag(MOD,"userId"), isNpc = String(uid).startsWith("npc:");
    const u = game.users.get(uid);
    const on = u?.active || u?.isGM || isNpc;
    return `<div style="display:flex;align-items:center;gap:6px;margin:3px 0"><label style="display:flex;gap:8px;align-items:center;flex:1"><input type="checkbox" class="h" data-id="${h.id}" ${on?"checked":""}> ${ownerName(h)} ${isNpc?"🤖":(u?.active?"🟢":"⚪")}</label>${isNpc?`<a class="delh" data-id="${h.id}" style="cursor:pointer">🗑️</a>`:""}</div>`;
  }).join("");
  const dlg = openDialog({
    title:t("macros.spike-new-round"),
    content:`<div style="font-size:13px"><p>${t("spike.newRound.players")}</p>${rows}
      <div style="display:flex;gap:6px;align-items:center;margin:6px 0"><input id="npcname" type="text" placeholder="${t("spike.newRound.npcPlaceholder")}" style="flex:1"><button id="addnpc" type="button" style="width:90px">${t("spike.newRound.addNpc")}</button></div>
      <div class="form-group"><label>${t("spike.newRound.buyin")}</label><input id="buyin" type="number" value="20" style="width:80px"></div>
      <label style="font-size:12px;display:block"><input type="checkbox" id="debit" checked> ${t("spike.newRound.debit")}</label>
      <p style="opacity:.75;font-size:11px">${t("spike.newRound.hint")}</p></div>`,
    buttons:{
      ok:{ icon:'<i class="fas fa-random"></i>', label:t("spike.newRound.deal"), callback: async (html)=>{
        let sel = [...html[0].querySelectorAll(".h:checked")].map(e=>game.cards.get(e.dataset.id)).filter(Boolean);
        if(!sel.length){ ui.notifications.warn(t("spike.newRound.noPlayers")); return; }
        const buyin=+html[0].querySelector("#buyin").value||0, debit=html[0].querySelector("#debit").checked;
        const CRED="system.stats.credits.value";
        const actorOf = h=>{ const uid=h.getFlag(MOD,"userId"); return String(uid).startsWith("npc:")?null:(game.users.get(uid)?.character??null); };
        // a player who cannot pay the buy-in sits out: no cards, and no credits counted in the pot
        const broke = (debit && buyin>0) ? sel.filter(h=>{ const a=actorOf(h); return a && (foundry.utils.getProperty(a,CRED)??0)<buyin; }) : [];
        sel = sel.filter(h=>!broke.includes(h));
        if(!sel.length){ ui.notifications.warn(t("spike.newRound.noPlayers")); return; }
        await (deck.recall ?? deck.reset).call(deck, {chatNotification:false});
        await deck.shuffle({chatNotification:false});
        await deck.deal(sel, 2, {how:CONST.CARD_DRAW_MODES.RANDOM, chatNotification:false});
        await deck.unsetFlag("world","srig");
        let credTxt="";
        if(buyin>0){
          const manche = (deck.getFlag("world","pots")?.manche ?? 0) + buyin*sel.length;
          await deck.setFlag("world","pots",{manche});
          if(debit){
            const paid=[],manual=[];
            for(const h of sel){
              const a=actorOf(h);
              if(!a){ manual.push(ownerName(h)); continue; }
              const cur=foundry.utils.getProperty(a,CRED)??0;
              await a.update({[CRED]:cur-buyin}); paid.push(ownerName(h));
            }
            const brokeTxt = broke.map(h=>t("spike.newRound.brokeEntry",{name:ownerName(h), n:foundry.utils.getProperty(actorOf(h),CRED)??0}));
            credTxt=`<div style="font-size:12px;margin-top:3px">${t("spike.newRound.potLine",{n:manche})} ${paid.length?`${t("spike.newRound.debited",{names:paid.join(", ")})} `:""}${manual.length?`${t("spike.newRound.manual",{names:manual.join(", ")})} `:""}${brokeTxt.length?`<span style="color:#e8626d">${t("spike.newRound.broke",{names:brokeTxt.join(", ")})}</span>`:""}</div>`;
          } else credTxt=`<div style="font-size:12px;margin-top:3px">${t("spike.newRound.potManual",{n:manche})}</div>`;
        }
        const names = sel.map(h=>ownerName(h)).join(", ");
        say(`<h3 style="margin:.1em 0;color:#c9a54a">${t("spike.newRound.chatTitle")}</h3>
          <div>${t("spike.newRound.dealt",{names})}</div>
          ${credTxt}
          <div style="margin-top:4px;font-size:12px;opacity:.85">${t("spike.newRound.goal")}</div>`);
      }},
      cancel:{ icon:'<i class="fas fa-times"></i>', label:t("common.cancel") },
    }, default:"ok",
    render:(html)=>{
      html[0].querySelector("#addnpc").addEventListener("click", async ()=>{
        const nom = html[0].querySelector("#npcname").value.trim();
        if(!nom) return ui.notifications.warn(t("spike.newRound.npcNoName"));
        await Cards.create({name:t("stacks.spike-hand",{name:t("spike.newRound.npcName",{name:nom})}), type:"hand", img:`${A}spike/back.svg`,
          ownership:{default:0}, flags:{[MOD]:{role:"spike-hand", userId:`npc:${nom.replace(/[.:]/g,"")}:${foundry.utils.randomID(4)}`}}});
        ui.notifications.info(t("spike.newRound.npcJoined",{name:nom}));
        dlg.close();
        run(scope);
      });
      html[0].querySelectorAll(".delh").forEach(b=>b.addEventListener("click", async ev=>{
        await game.cards.get(ev.currentTarget.dataset.id)?.delete();
        dlg.close();
        run(scope);
      }));
    }
  });
  dlg.render(true);
}
