// Corellian Spike — player hand window: draw / swap / discard / stand / junk (one action per turn).
import { MOD, t, resetFlag } from "../util.mjs";

export default async function run(scope = {}) {
  const deck = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-deck");
  const discard = game.cards.find(c=>c.flags?.[MOD]?.role==="spike-discard");
  const hands = game.cards.filter(c=>c.flags?.[MOD]?.role==="spike-hand");
  if(!deck || !discard){ ui.notifications.error(t("spike.warn.noTable")); return; }
  const CARD = (inner)=>`<div style="border:1px solid #c9a54a88;border-radius:8px;padding:8px 10px;font-size:13px;background:linear-gradient(160deg,#141a28,#0a0e16);color:#e8e2d0">${inner}</div>`;
  const say = (inner)=>ChatMessage.create({speaker:{alias:t("spike.chat.alias")}, content:CARD(inner)});
  const ownerName = h => { const uid=h.getFlag(MOD,"userId"); return String(uid).startsWith("npc:") ? String(uid).split(":")[1] : (game.users.get(uid)?.name ?? h.name); };
  function evalHand(cs){
    const vals = cs.map(c=>c.value ?? 0);
    const sum = vals.reduce((a,b)=>a+b,0);
    const sylops = cs.filter(c=>c.suit==="sylop").length;
    const posSum = vals.filter(v=>v>0).reduce((a,b)=>a+b,0);
    let tier, label;
    if(cs.length===2 && sylops===2){ tier=0; label=t("spike.hand.pureSabacc"); }
    else if(cs.length && sum===0){ tier=1; label=t("spike.hand.sabaccZero"); }
    else { tier=2; label=t("spike.hand.total",{sum:`${sum>0?"+":""}${sum}`}); }
    return {sum, tier, label, n:cs.length, posSum, sylops};
  }
  let my = hands.find(h=>h.getFlag(MOD,"userId")===game.user.id) ?? null;
  if(game.user.isGM){
    const playable = hands.filter(h=>{ const u=h.getFlag(MOD,"userId"); return u===game.user.id || String(u).startsWith("npc:") || game.users.get(u)?.isGM; });
    if(playable.length>1){
      my = await new Promise(res=>new Dialog({ title:t("spike.myHand.pickTitle"),
        content:`<p style="text-align:center;font-size:12px;opacity:.8">${t("spike.myHand.pickHint")}</p>`,
        buttons:Object.fromEntries(playable.map((h,i)=>[`b${i}`,{label:ownerName(h),callback:()=>res(h)}])),
        close:()=>res(null)}).render(true));
      if(!my) return;
    } else if(!my) my = playable[0] ?? null;
  }
  if(!my){ ui.notifications.warn(t("spike.myHand.noHand")); return; }
  const me = ()=>game.user.name;
  const topDiscard = ()=>discard.cards.contents.sort((a,b)=>b.sort-a.sort)[0];
  const selId = (html)=>html[0].querySelector('input[name="selc"]:checked')?.value;

  function show(){
    const cs = my.cards.contents.sort((a,b)=>a.sort-b.sort);
    const e = evalHand(cs);
    const imgs = cs.length ? cs.map(c=>`<label style="cursor:pointer;text-align:center"><input type="radio" name="selc" value="${c.id}" style="display:block;margin:0 auto 3px"><img src="${c.faces[0].img}" width="76" title="${c.suit==="sylop"?t("spike.card.sylop"):t("spike.card.value",{v:(c.value>0?"+":"")+c.value})}" style="border-radius:6px;border:1px solid #0007"></label>`).join("")
      : `<i style="opacity:.6">${t("spike.myHand.empty")}</i>`;
    const top = topDiscard();
    const content = `<div style="font-size:13px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;padding:6px;background:#0002;border-radius:8px">${imgs}</div>
      <div style="text-align:center;margin:8px 0 4px;font-size:15px"><b>${e.label}</b> <span style="opacity:.7">${e.n>1?t("spike.myHand.nCardsMany",{n:e.n}):t("spike.myHand.nCardsOne",{n:e.n})}</span></div>
      ${cs.length?`<div style="text-align:center;font-size:12px;opacity:.75">${cs.map(c=>c.suit==="sylop"?t("spike.card.sylopShort"):(c.value>0?"+":"")+c.value).join(" ")} = <b>${e.sum>0?"+":""}${e.sum}</b></div>`:""}
      <div style="text-align:center;font-size:12px;opacity:.8">${t("spike.myHand.topDiscard",{card:top?top.name:"—"})}</div>
      <hr><div style="font-size:11px;opacity:.7">${t("spike.myHand.hint")}</div></div>`;
    new Dialog({ title:t("spike.myHand.title",{name:ownerName(my)}), content, buttons:{
      draw:{ icon:'<i class="fas fa-plus"></i>', label:t("spike.myHand.draw"), callback: async ()=>{
        if(!deck.availableCards.length){ ui.notifications.warn(t("spike.myHand.deckEmpty")); return show(); }
        const uid = my.getFlag(MOD,"userId");
        const rig = foundry.utils.deepClone(deck.getFlag("world","srig") ?? {});
        const rc = rig[uid] ? deck.cards.get(rig[uid]) : null;
        if(rc && !rc.drawn){
          await deck.pass(my,[rc.id],{chatNotification:false});
          delete rig[uid];
          await resetFlag(deck,"world","srig",rig);
        } else {
          await my.draw(deck, 1, {how:CONST.CARD_DRAW_MODES.RANDOM, chatNotification:false});
        }
        say(t("spike.chat.draw",{name:me()})); show();
      }},
      swap:{ icon:'<i class="fas fa-exchange-alt"></i>', label:t("spike.myHand.swap"), callback: async (html)=>{
        const id = selId(html), top = topDiscard();
        if(!id){ ui.notifications.warn(t("spike.myHand.pickCardSwap")); return show(); }
        if(!top){ ui.notifications.warn(t("spike.myHand.discardEmpty")); return show(); }
        await my.pass(discard, [id], {chatNotification:false});
        await discard.pass(my, [top.id], {chatNotification:false});
        say(t("spike.chat.swap",{name:me(), card:top.name})); show();
      }},
      disc:{ icon:'<i class="fas fa-arrow-down"></i>', label:t("spike.myHand.discard"), callback: async (html)=>{
        const id = selId(html);
        if(!id){ ui.notifications.warn(t("spike.myHand.pickCard")); return show(); }
        const c = my.cards.get(id);
        await my.pass(discard, [id], {chatNotification:false});
        say(t("spike.chat.discard",{name:me(), card:c.name})); show();
      }},
      stand:{ icon:'<i class="fas fa-hand-paper"></i>', label:t("spike.myHand.stand"), callback: ()=>say(t("spike.chat.stand",{name:me()})) },
      junk:{ icon:'<i class="fas fa-trash"></i>', label:t("spike.myHand.junk"), callback: async ()=>{
        const ids = my.cards.map(c=>c.id);
        if(ids.length) await my.pass(discard, ids, {chatNotification:false});
        say(t("spike.chat.junk",{name:me()}));
      }},
    }, default:"draw" }, {width:520}).render(true);
  }
  show();
}
