// Corellian Spike — pots window: bet into round pot, feed the Sabacc pot (ante), GM pays out.
import { MOD, t, myActor, openDialog } from "../util.mjs";
import { say, ownerName, spikeTable } from "./spike-common.mjs";
import { setStackFlag } from "../net.mjs";

export default async function run(scope = {}) {
  const T = spikeTable(); if (!T) return;
  const { deck, discard, hands } = T;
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
    const pick = await new Promise(res=>openDialog({title:t("spike.pots.whoWins",{pot:potName}),
      buttons:Object.fromEntries(choices.map((c,i)=>[`b${i}`,{label:c.name,callback:()=>res(c)}])),
      close:()=>res(null)}));
    if(!pick) return null;
    const uid = pick.h.getFlag(MOD,"userId");
    const a = String(uid).startsWith("npc:") ? null : game.users.get(uid)?.character;
    if(a){ const cur=foundry.utils.getProperty(a,CRED)??0; await a.update({[CRED]:cur+amount});
      return `<b>${pick.name}</b> ${t("spike.pots.sheet",{from:cur, to:cur+amount})}`; }
    return `<b>${pick.name}</b> ${t("spike.pots.payManual")}`;
  }
  function show(){
    const p = {manche:0, sabacc:0, ...deck.getFlag("world","pots")};
    const gm = game.user.isGM;
    const content = `<div style="font-size:13px;text-align:center">
      <div style="display:flex;gap:10px;justify-content:center;margin:6px 0">
        <div style="border:2px solid #c9a54a;border-radius:50%;width:110px;height:110px;display:flex;flex-direction:column;justify-content:center"><span style="font-size:11px;opacity:.8">${t("spike.pots.roundPot")}</span><b style="font-size:22px">${p.manche}</b><span style="font-size:10px;opacity:.6">${t("spike.pots.credits")}</span></div>
        <div style="border:2px solid #e8626d;border-radius:50%;width:110px;height:110px;display:flex;flex-direction:column;justify-content:center"><span style="font-size:11px;opacity:.8">${t("spike.pots.sabaccPot")}</span><b style="font-size:22px">${p.sabacc}</b><span style="font-size:10px;opacity:.6">${t("spike.pots.credits")}</span></div>
      </div>
      <div style="font-size:11px;opacity:.7">${t("spike.pots.hint")}</div></div>`;
    // the pot is read again at click time: this window may have been open while others bet
    const pots = ()=>({manche:0, sabacc:0, ...deck.getFlag("world","pots")});
    const add = async (key, amt, chatKey)=>{
      const d=await debit(amt); if(d===null) return show();
      const total = (pots()[key]||0)+amt;
      await setStackFlag(deck,"world","pots",{[key]:total});
      say(`${t(chatKey,{name:me(), n:amt, total})}${d}`); show();
    };
    const pay = async (key, potName, chatKey)=>{
      const n = pots()[key]||0;
      const to=await payTo(n,t(potName)); if(!to) return show();
      await setStackFlag(deck,"world","pots",{[key]:0}); say(t(chatKey,{n, to})); show();
    };
    const btns = {
      b5:{ label:t("spike.pots.bet",{n:5}), callback:()=>add("manche",5,"spike.pots.chatBet") },
      b20:{ label:t("spike.pots.bet",{n:20}), callback:()=>add("manche",20,"spike.pots.chatBet") },
      ante:{ label:t("spike.pots.ante"), callback:()=>add("sabacc",10,"spike.pots.chatAnte") },
    };
    if(gm){
      btns.payM = { label:t("spike.pots.payRound"), callback:()=>pay("manche","spike.pots.roundPotName","spike.pots.chatPayRound") };
      btns.payS = { label:t("spike.pots.paySabacc"), callback:()=>pay("sabacc","spike.pots.sabaccPotName","spike.pots.chatPaySabacc") };
    }
    btns.close = { icon:'<i class="fas fa-times"></i>', label:t("common.close") };
    openDialog({ title:t("macros.spike-pots"), content, buttons:btns, default:"close" }, {width:460});
  }
  show();
}
