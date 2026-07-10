// Corellian Spike — new round: pick players/NPCs, take buy-ins, recall + shuffle + deal 2 cards each.
import { MOD, A, t } from "../util.mjs";

export default async function run(scope = {}) {
  if(!game.user.isGM){ ui.notifications.warn(t("common.gmOnly")); return; }
  const deck = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-deck");
  const discard = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-discard");
  const hands = game.cards.filter(c=>c.flags?.[MOD]?.role==="spike-hand");
  if(!deck || !discard){ ui.notifications.error(t("spike.warn.noTable")); return; }
  const CARD = (inner)=>`<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#141a28,#0a0e16);color:#e8e2d0">${inner}</div>`;
  const say = (inner)=>ChatMessage.create({speaker:{alias:t("spike.chat.alias")}, content:CARD(inner)});
  const ownerName = h => { const uid=h.getFlag(MOD,"userId"); return String(uid).startsWith("npc:") ? String(uid).split(":")[1] : (game.users.get(uid)?.name ?? h.name); };
  const rows = hands.map(h=>{
    const uid = h.getFlag(MOD,"userId"), isNpc = String(uid).startsWith("npc:");
    const u = game.users.get(uid);
    const on = u?.active || u?.isGM || isNpc;
    return `<div style="display:flex;align-items:center;gap:6px;margin:3px 0"><label style="display:flex;gap:8px;align-items:center;flex:1"><input type="checkbox" class="h" data-id="${h.id}" ${on?"checked":""}> ${ownerName(h)} ${isNpc?"🤖":(u?.active?"🟢":"⚪")}</label>${isNpc?`<a class="delh" data-id="${h.id}" style="cursor:pointer">🗑️</a>`:""}</div>`;
  }).join("");
  const dlg = new Dialog({
    title:t("macros.spike-new-round"),
    content:`<div style="font-size:13px"><p>${t("spike.newRound.players")}</p>${rows}
      <div style="display:flex;gap:6px;align-items:center;margin:6px 0"><input id="npcname" type="text" placeholder="${t("spike.newRound.npcPlaceholder")}" style="flex:1"><button id="addnpc" type="button" style="width:90px">${t("spike.newRound.addNpc")}</button></div>
      <div class="form-group"><label>${t("spike.newRound.buyin")}</label><input id="buyin" type="number" value="20" style="width:80px"></div>
      <label style="font-size:12px;display:block"><input type="checkbox" id="debit" checked> ${t("spike.newRound.debit")}</label>
      <p style="opacity:.75;font-size:11px">${t("spike.newRound.hint")}</p></div>`,
    buttons:{
      ok:{ icon:'<i class="fas fa-random"></i>', label:t("spike.newRound.deal"), callback: async (html)=>{
        const sel = [...html[0].querySelectorAll(".h:checked")].map(e=>game.cards.get(e.dataset.id)).filter(Boolean);
        if(!sel.length){ ui.notifications.warn(t("spike.newRound.noPlayers")); return; }
        await (deck.recall ?? deck.reset).call(deck, {chatNotification:false});
        await deck.shuffle({chatNotification:false});
        await deck.deal(sel, 2, {how:CONST.CARD_DRAW_MODES.RANDOM, chatNotification:false});
        await deck.unsetFlag("world","srig");
        const buyin=+html[0].querySelector("#buyin").value||0, debit=html[0].querySelector("#debit").checked;
        let credTxt="";
        if(buyin>0){
          const pots = deck.getFlag("world","pots") ?? {manche:0,sabacc:0};
          pots.manche += buyin*sel.length;
          await deck.setFlag("world","pots",pots);
          if(debit){
            const CRED="system.stats.credits.value"; const paid=[],manual=[],broke=[];
            for(const h of sel){
              const uid=h.getFlag(MOD,"userId");
              const a=String(uid).startsWith("npc:")?null:(game.users.get(uid)?.character??null);
              if(!a){ manual.push(ownerName(h)); continue; }
              const cur=foundry.utils.getProperty(a,CRED)??0;
              if(cur<buyin){ broke.push(t("spike.newRound.brokeEntry",{name:ownerName(h), n:cur})); continue; }
              await a.update({[CRED]:cur-buyin}); paid.push(ownerName(h));
            }
            credTxt=`<div style="font-size:12px;margin-top:3px">${t("spike.newRound.potLine",{n:pots.manche})} ${paid.length?`${t("spike.newRound.debited",{names:paid.join(", ")})} `:""}${manual.length?`${t("spike.newRound.manual",{names:manual.join(", ")})} `:""}${broke.length?`<span style="color:#e8626d">${t("spike.newRound.broke",{names:broke.join(", ")})}</span>`:""}</div>`;
          } else credTxt=`<div style="font-size:12px;margin-top:3px">${t("spike.newRound.potManual",{n:pots.manche})}</div>`;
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
          ownership:{default:0}, flags:{[MOD]:{role:"spike-hand", userId:`npc:${nom}:${foundry.utils.randomID(4)}`}}});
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
