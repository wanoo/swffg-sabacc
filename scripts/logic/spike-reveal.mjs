// Corellian Spike — reveal: 17-hand ranked evaluator (validated vs official PDF), winner, pots, FX.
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
  // ===== Corellian Spike evaluator — 17 ranked hands (internal names are stable IDs, translated only for display) =====
  const toCards = cs => cs.map(c=>({ v: c.suit==="sylop"?0:(c.value??0), suit: c.suit==="sylop"?null:c.suit }));
  function classify(cards){
    const sum = cards.reduce((s,c)=>s+c.v,0);
    const sylops = cards.filter(c=>c.v===0).length;
    const nonSylop = cards.filter(c=>c.v!==0);
    const n = cards.length;
    const absArr = nonSylop.map(c=>Math.abs(c.v));
    const absCount = {}; absArr.forEach(a=>absCount[a]=(absCount[a]||0)+1);
    const absEntries = Object.entries(absCount).map(([a,c])=>[+a,c]);
    const quad = absEntries.find(([a,c])=>c===4);
    const triplet = absEntries.find(([a,c])=>c===3);
    const pairs = absEntries.filter(([a,c])=>c===2).map(([a])=>a).sort((x,y)=>y-x);
    const uAbs = [...new Set(absArr)].sort((x,y)=>x-y);
    const consecutive = arr => arr.length>=2 && arr.length===new Set(arr).size && arr[arr.length-1]-arr[0]===arr.length-1;
    const maxAbs = absArr.length?Math.max(...absArr):0;
    const signUniform = absV => { const g=nonSylop.filter(c=>Math.abs(c.v)===absV); return g.every(c=>c.v>0)||g.every(c=>c.v<0); };
    if(sum!==0) return {cat:2, rank:null, name:"Nulrhek", keys:[], sum};
    const R=(rank,name,keys)=>({cat:0,rank,name,keys,sum:0});
    if(n===5 && sylops===1 && quad){ const a=quad[0], grp=nonSylop.filter(c=>Math.abs(c.v)===a);
      if(grp.reduce((s,c)=>s+c.v,0)===0) return a===10?R(1,"Full Sabacc",[10]):R(2,"Fleet",[a]); }
    if(n===5 && sylops===0 && triplet && pairs.length===1){ const ta=triplet[0],pa=pairs[0];
      if(ta!==pa && signUniform(ta) && signUniform(pa)){ const tg=nonSylop.filter(c=>Math.abs(c.v)===ta),pg=nonSylop.filter(c=>Math.abs(c.v)===pa);
        if(Math.sign(tg[0].v)!==Math.sign(pg[0].v)) return R(3,"Rhylet",[ta]); } }
    if(n===5 && sylops===0 && triplet && pairs.length===1) return R(4,"Wild Rhylet",[triplet[0]]);
    if(n===5 && sylops===0){ const s=cards.map(c=>c.v).sort((a,b)=>a-b);
      if(JSON.stringify(s)===JSON.stringify([-4,-3,-2,-1,10])||JSON.stringify(s)===JSON.stringify([-10,1,2,3,4])) return R(5,"Gee Whiz",[10]); }
    if(n===5 && sylops===0 && consecutive(uAbs) && uAbs.length===5) return R(6,"Full Straight",[maxAbs]);
    if(n===5 && sylops===1 && consecutive(uAbs) && uAbs.length===4) return R(7,"Sylop Straight Khyron",[maxAbs]);
    if(n===5 && sylops===0 && quad) return R(8,"Five Card Squad",[quad[0]]);
    if(n===4 && sylops===0 && quad) return R(9,"Squadron",[quad[0]]);
    if(sylops===1 && pairs.length===2 && !triplet && !quad && nonSylop.length===4) return R(10,"Sylop Rule of Two",pairs);
    if(sylops===0 && triplet && pairs.length===0 && (n===4||n===5)) return R(11,"Banthas Wild",[triplet[0]]);
    if(n===2 && sylops===2) return R(12,"Pure Sabacc",[]);
    if(n===4 && sylops===0 && consecutive(uAbs) && uAbs.length===4) return R(13,"Straight Khyron",[maxAbs]);
    if(n===4 && sylops===2 && pairs.length===1 && nonSylop.length===2) return R(14,"Idiot's Rule",[pairs[0]]);
    if(sylops===0 && pairs.length===2 && !triplet && !quad) return R(15,"Rule of Two",pairs);
    if(n===3 && sylops===1 && pairs.length===1 && nonSylop.length===2) return R(16,"Yee-Haa",[pairs[0]]);
    if(pairs.length>=1) return R(17,"Pair",[pairs[0]]);
    return {cat:1, rank:null, name:"Sabacc", keys:[], sum:0};
  }
  function metrics(cards){ const abs=cards.map(c=>Math.abs(c.v));
    return { n:cards.length, sumAbs:abs.reduce((a,b)=>a+b,0), sortedAbs:[...abs].sort((a,b)=>b-a),
      sortedPos:cards.filter(c=>c.v>0).map(c=>c.v).sort((a,b)=>b-a), suited:new Set(cards.filter(c=>c.v!==0).map(c=>c.suit)).size<=1 }; }
  const cmpArr=(a,b)=>{ for(let i=0;i<Math.max(a.length,b.length);i++){const x=a[i]??-1,y=b[i]??-1; if(x!==y) return y-x;} return 0; };
  function general(A,B){ const ma=metrics(A),mb=metrics(B);
    if(ma.n!==mb.n) return mb.n-ma.n; if(ma.sumAbs!==mb.sumAbs) return mb.sumAbs-ma.sumAbs;
    const sa=cmpArr(ma.sortedAbs,mb.sortedAbs); if(sa!==0) return sa;
    const sp=cmpArr(ma.sortedPos,mb.sortedPos); if(sp!==0) return sp;
    if(ma.suited!==mb.suited) return ma.suited?-1:1; return 0; }
  function compare(A,B){ const ca=classify(A),cb=classify(B);
    if(ca.cat!==cb.cat) return ca.cat-cb.cat;
    if(ca.cat===2){ const da=Math.abs(ca.sum),db=Math.abs(cb.sum); if(da!==db) return da-db;
      if((ca.sum>0)!==(cb.sum>0)) return cb.sum>0?1:-1; return general(A,B); }
    if(ca.cat===0){ if(ca.rank!==cb.rank) return ca.rank-cb.rank; const k=cmpArr(ca.keys,cb.keys); if(k!==0) return k; return general(A,B); }
    return general(A,B); }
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

  const pots = deck.getFlag("world","pots") ?? {manche:0, sabacc:0};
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
