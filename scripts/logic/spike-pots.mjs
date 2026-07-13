// Corellian Spike — pots window: bet into round pot, feed the Sabacc pot (ante), GM pays out.
import { MOD, t, myActor } from "../util.mjs";
import { setStackFlag } from "../net.mjs";

export default async function run(scope = {}) {
  const deck = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-deck");
  const discard = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-discard");
  const hands = game.cards.filter(c=>c.flags?.[MOD]?.role==="spike-hand");
  if(!deck || !discard){ ui.notifications.error(t("spike.warn.noTable")); return; }
  const CARD = (inner)=>`<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#141a28,#0a0e16);color:#e8e2d0">${inner}</div>`;
  const say = (inner)=>ChatMessage.create({speaker:{alias:t("spike.chat.alias")}, content:CARD(inner)});
  const ownerName = h => { const uid=h.getFlag(MOD,"userId"); return String(uid).startsWith("npc:") ? String(uid).split(":")[1] : (game.users.get(uid)?.name ?? h.name); };
  const me = ()=>game.user.name;
  const CRED = "system.stats.credits.value";
  async function debit(amt){
    const a = myActor(); if(!a) return ` ${t("spike.pots.cashOnly")}`;
    const cur = foundry.utils.getProperty(a,CRED)??0;
    if(cur<amt){ ui.notifications.warn(t("spike.pots.insufficient",{n:cur})); return null; }
    await a.update({[CRED]:cur-amt});
    return ` ${t("spike.pots.sheet",{from:cur, to:cur-amt})}`;
  }
  async function payTo(amount, potName){
    const choices = hands.map(h=>({h, name:ownerName(h)}));
    const pick = await new Promise(res=>new Dialog({title:t("spike.pots.whoWins",{pot:potName}),
      buttons:Object.fromEntries(choices.map((c,i)=>[`b${i}`,{label:c.name,callback:()=>res(c)}])),
      close:()=>res(null)}).render(true));
    if(!pick) return null;
    const uid = pick.h.getFlag(MOD,"userId");
    const a = String(uid).startsWith("npc:") ? null : game.users.get(uid)?.character;
    if(a){ const cur=foundry.utils.getProperty(a,CRED)??0; await a.update({[CRED]:cur+amount});
      return `<b>${pick.name}</b> ${t("spike.pots.sheet",{from:cur, to:cur+amount})}`; }
    return `<b>${pick.name}</b> ${t("spike.pots.payManual")}`;
  }
  function show(){
    const p = deck.getFlag("world","pots") ?? {manche:0, sabacc:0};
    const gm = game.user.isGM;
    const content = `<div style="font-size:13px;text-align:center">
      <div style="display:flex;gap:10px;justify-content:center;margin:6px 0">
        <div style="border:2px solid #c9a54a;border-radius:50%;width:110px;height:110px;display:flex;flex-direction:column;justify-content:center"><span style="font-size:11px;opacity:.8">${t("spike.pots.roundPot")}</span><b style="font-size:22px">${p.manche}</b><span style="font-size:10px;opacity:.6">${t("spike.pots.credits")}</span></div>
        <div style="border:2px solid #e8626d;border-radius:50%;width:110px;height:110px;display:flex;flex-direction:column;justify-content:center"><span style="font-size:11px;opacity:.8">${t("spike.pots.sabaccPot")}</span><b style="font-size:22px">${p.sabacc}</b><span style="font-size:10px;opacity:.6">${t("spike.pots.credits")}</span></div>
      </div>
      <div style="font-size:11px;opacity:.7">${t("spike.pots.hint")}</div></div>`;
    const btns = {
      b5:{ label:t("spike.pots.bet",{n:5}), callback:async ()=>{ const d=await debit(5); if(d===null) return show(); await setStackFlag(deck,"world","pots",{...p, manche:p.manche+5}); say(`${t("spike.pots.chatBet",{name:me(), n:5, total:p.manche+5})}${d}`); show(); }},
      b20:{ label:t("spike.pots.bet",{n:20}), callback:async ()=>{ const d=await debit(20); if(d===null) return show(); await setStackFlag(deck,"world","pots",{...p, manche:p.manche+20}); say(`${t("spike.pots.chatBet",{name:me(), n:20, total:p.manche+20})}${d}`); show(); }},
      ante:{ label:t("spike.pots.ante"), callback:async ()=>{ const d=await debit(10); if(d===null) return show(); await setStackFlag(deck,"world","pots",{...p, sabacc:p.sabacc+10}); say(`${t("spike.pots.chatAnte",{name:me(), n:10, total:p.sabacc+10})}${d}`); show(); }},
    };
    if(gm){
      btns.payM = { label:t("spike.pots.payRound"), callback:async ()=>{ const to=await payTo(p.manche,t("spike.pots.roundPotName")); if(!to) return show(); await setStackFlag(deck,"world","pots",{...p, manche:0}); say(t("spike.pots.chatPayRound",{n:p.manche, to})); show(); }};
      btns.payS = { label:t("spike.pots.paySabacc"), callback:async ()=>{ const to=await payTo(p.sabacc,t("spike.pots.sabaccPotName")); if(!to) return show(); await setStackFlag(deck,"world","pots",{...p, sabacc:0}); say(t("spike.pots.chatPaySabacc",{n:p.sabacc, to})); show(); }};
    }
    btns.close = { icon:'<i class="fas fa-times"></i>', label:t("common.close") };
    new Dialog({ title:t("macros.spike-pots"), content, buttons:btns, default:"close" }, {width:460}).render(true);
  }
  show();
}
