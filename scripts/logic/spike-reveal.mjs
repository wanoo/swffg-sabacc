// Corellian Spike — reveal: 17-hand ranked evaluator (validated vs official PDF), winner, pots, FX.
import { MOD, A, t } from "../util.mjs";
import { say, ownerName, spikeTable } from "./spike-common.mjs";
import { toCards, classify, compare } from "./rank.mjs";

export default async function run(scope = {}) {
  if(!game.user.isGM){ ui.notifications.warn(t("common.gmOnly")); return; }
  const T = spikeTable(); if (!T) return;
  const { deck, discard, hands } = T;
  const HKEY = {"Full Sabacc":"fullSabacc","Fleet":"fleet","Rhylet":"rhylet","Wild Rhylet":"wildRhylet","Gee Whiz":"geeWhiz","Full Straight":"fullStraight","Sylop Straight Khyron":"sylopStraightKhyron","Five Card Squad":"fiveCardSquad","Squadron":"squadron","Sylop Rule of Two":"sylopRuleOfTwo","Banthas Wild":"banthasWild","Pure Sabacc":"pureSabacc","Straight Khyron":"straightKhyron","Idiot's Rule":"idiotsRule","Rule of Two":"ruleOfTwo","Yee-Haa":"yeeHaa","Pair":"pair","Sabacc":"sabacc","Nulrhek":"nulrhek"};
  const label = c => {
    if(c.cat===2) return `${t("hands.nulrhek")} ${c.sum>0?"+":""}${c.sum}`;
    if(c.cat===1) return t("spike.reveal.sabaccZero");
    const nm = t(`hands.${HKEY[c.name] ?? "pair"}`);
    return `${nm}${c.keys.length?` <span style="opacity:.7">${t("spike.reveal.key",{k:c.keys.join("/")})}</span>`:""}`; };

  const inPlay = hands.map(h=>({h, cs:h.cards.contents.sort((a,b)=>a.sort-b.sort)})).filter(x=>x.cs.length);
  if(!inPlay.length){ ui.notifications.warn(t("spike.reveal.noHands")); return; }
  const evald = inPlay.map(x=>{ const C=toCards(x.cs); return {...x, C, cl:classify(C), name:ownerName(x.h)}; });
  evald.sort((x,y)=> compare(x.C, y.C));
  const best = evald[0];
  const winners = evald.filter(x=> compare(best.C, x.C)===0 && compare(x.C, best.C)===0);
  const tie = winners.length>1;

  const rows = evald.map(x=>{
    const win = winners.includes(x);
    const imgs = x.cs.map(c=>`<img src="${c.faces[0].img}" width="52" title="${c.suit==="sylop"?t("spike.card.sylop"):t("spike.card.value",{v:(c.value>0?"+":"")+c.value})}" style="border-radius:4px;margin:1px">`).join("");
    return `<div style="display:flex;align-items:center;gap:8px;margin:5px 0;padding:5px 7px;border-radius:6px;${win?"background:#c9a54a22;border:1px solid #c9a54a":"background:#0003"}">
      <div style="min-width:96px"><b>${win?"🏆 ":""}${x.name}</b></div><div style="flex:1">${imgs}</div>
      <div style="min-width:150px;text-align:right;font-size:12px"><b>${label(x.cl)}</b></div></div>`;
  }).join("");

  const pots = {manche:0, sabacc:0, ...deck.getFlag("world","pots")};
  const bestSabacc = best.cl.cat<=1;         // sum 0
  const bestRanked = best.cl.cat===0;
  async function payFiche(amount, who){
    const CRED="system.stats.credits.value"; const uid=who.h.getFlag(MOD,"userId");
    const a=String(uid).startsWith("npc:")?null:game.users.get(uid)?.character;
    if(a){ const cur=foundry.utils.getProperty(a,CRED)??0; await a.update({[CRED]:cur+amount}); return ` 💳 (${who.name} : ${cur}→${cur+amount})`; }
    return ` ${t("spike.reveal.payManual",{name:who.name})}`;
  }
  let potTxt="";
  if(!tie){
    if(pots.manche>0){ const tx=await payFiche(pots.manche, winners[0]); pots.manche=0; potTxt+=`<div>${t("spike.reveal.potRound",{name:winners[0].name})}${tx}</div>`; }
    if(bestSabacc && pots.sabacc>0){ const tx=await payFiche(pots.sabacc, winners[0]); pots.sabacc=0; potTxt+=`<div>${t("spike.reveal.potSabacc")}${tx}</div>`; }
    await deck.setFlag("world","pots",pots);
  } else if(pots.manche>0){ potTxt=`<div>${t("spike.reveal.potSplit",{names:winners.map(w=>w.name).join(" & ")})}</div>`; }

  try{
    if(typeof Sequence !== "undefined"){
      const r=canvas.dimensions.sceneRect, c={x:r.x+r.width/2, y:r.y+r.height/2};
      const seq=new Sequence();
      if(bestRanked && best.cl.rank<=9){   // elite hand: big show
        seq.effect().file("jb2a.divine_smite.caster.reversed.blueyellow").atLocation(c).scale(3.4);
        seq.effect().file("jb2a.twinkling_stars.points09").atLocation(c).scale(3).duration(4000).fadeOut(1000).delay(200);
      }
      if(bestSabacc){
        seq.effect().file("jb2a.shimmer.01").atLocation(c).scale(2.6).fadeIn(250).fadeOut(500).duration(2500);
        seq.effect().file("jb2a.twinkling_stars.points06").atLocation(c).scale(2.4).duration(3200).fadeOut(800).delay(300);
      }
      seq.effect().file("jb2a.divine_smite.caster.blueyellow").atLocation(c).scale(3).delay(400);
      seq.effect().file("jb2a.swirling_sparkles.01").atLocation(c).scale(2.6).duration(3500).fadeOut(900).delay(600);
      seq.sound().file(`${A}kessel/victoire-sabacc.wav`).volume(0.5).delay(400);
      seq.play();
    }
  }catch(e){ console.warn("Sabacc FX", e); }

  say(`<h3 style="margin:.1em 0;color:#c9a54a">${t("spike.reveal.title")}</h3>${rows}
    <div style="margin-top:5px">${tie?t("spike.reveal.tie",{names:winners.map(w=>w.name).join(" & ")}):t("spike.reveal.wins",{name:winners[0].name, hand:label(best.cl)})}</div>${potTxt}
    <div style="font-size:11px;opacity:.65;margin-top:3px">${t("spike.reveal.footer")}</div>`);
}
