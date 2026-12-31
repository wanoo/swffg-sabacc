/** Pure hand rankers (no Foundry) — covered by tests/rank.test.mjs. */

// ===== Corellian Spike — 17 ranked hands (internal names are stable IDs, translated only for display) =====
// compare(A,B) < 0 means A beats B.
export const toCards = cs => cs.map(c=>({ v: c.suit==="sylop"?0:(c.value??0), suit: c.suit==="sylop"?null:c.suit }));
export function classify(cards){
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
export function compare(A,B){ const ca=classify(A),cb=classify(B);
  if(ca.cat!==cb.cat) return ca.cat-cb.cat;
  if(ca.cat===2){ const da=Math.abs(ca.sum),db=Math.abs(cb.sum); if(da!==db) return da-db;
    if((ca.sum>0)!==(cb.sum>0)) return cb.sum>0?1:-1; return general(A,B); }
  if(ca.cat===0){ if(ca.rank!==cb.rank) return ca.rank-cb.rank; const k=cmpArr(ca.keys,cb.keys); if(k!==0) return k; return general(A,B); }
  return general(A,B); }

// ===== Kessel =====
/** One Kessel hand: `sylops` = number of Sylops, `nums` = the other values (Impostors already rolled).
 *  tier 0 pure sabacc, 1 pair, 2 no pair (v = gap). */
export function kesselRank(sylops, nums, deval = false) {
  if (sylops === 2) return { tier: 0, kind: "pure", v: 0 };
  if (sylops === 1) return deval ? { tier: 2, kind: "sylopDeval", v: Math.abs(nums[0]) } : { tier: 1, kind: "sylopPair", v: nums[0] };
  if (nums[0] === nums[1]) return { tier: 1, kind: "pair", v: nums[0] };
  return { tier: 2, kind: "value", v: Math.abs(nums[0] - nums[1]) };
}
/** Sort order between two kesselRank results under the round's shift tokens; < 0 means x beats y. */
export function kesselCmp(x, y, mods = {}) {
  const pairCmp = (a, b) => mods.prime ? Math.abs(a - mods.prime) - Math.abs(b - mods.prime) : mods.cook ? b - a : a - b;
  const ta = (mods.cook && x.tier === 0) ? 1 : x.tier, tb = (mods.cook && y.tier === 0) ? 1 : y.tier;
  if (ta !== tb) return ta - tb;
  if (ta === 0) return 0;
  if (ta === 1) return pairCmp(x.tier === 0 ? 0 : x.v, y.tier === 0 ? 0 : y.v);
  return mods.cook ? y.v - x.v : x.v - y.v;
}
