// Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, compare, kesselRank, kesselCmp } from "../scripts/logic/rank.mjs";

const H = (...vs) => vs.map(v => ({ v, suit: v === 0 ? null : "circle" }));
const name = (...vs) => classify(H(...vs)).name;

test("spike: named hands are recognised", () => {
  assert.equal(name(0, 0), "Pure Sabacc");
  assert.equal(name(10, 10, -10, -10, 0), "Full Sabacc");
  assert.equal(name(5, 5, -5, -5, 0), "Fleet");
  assert.equal(name(5, 5, -5, -5), "Squadron");
  assert.equal(name(3, -3, 0), "Yee-Haa");
  assert.equal(name(4, -4), "Pair");
  assert.equal(name(1, 2, -3), "Sabacc");
  assert.equal(name(1, 2), "Nulrhek");
});

test("spike: ranking order", () => {
  const beats = (a, b) => assert.ok(compare(H(...a), H(...b)) < 0, `${a} should beat ${b}`);
  beats([10, 10, -10, -10, 0], [0, 0]);      // Full Sabacc over Pure Sabacc
  beats([0, 0], [4, -4]);                    // Pure Sabacc over a pair
  beats([4, -4], [1, 2, -3]);                // a ranked hand over a plain sabacc
  beats([1, 2, -3], [1, 2]);                 // any sabacc over a nulrhek
  beats([1], [3]);                           // nulrhek: closest to zero
  beats([1], [-1]);                          // nulrhek: positive wins the tie
  assert.equal(compare(H(2, -2), H(2, -2)), 0);
});

test("kessel: hands and shift tokens", () => {
  const pure = kesselRank(2, []), pair3 = kesselRank(0, [3, 3]), pair1 = kesselRank(1, [1]), gap2 = kesselRank(0, [1, 3]);
  assert.deepEqual(gap2, { tier: 2, kind: "value", v: 2 });
  assert.deepEqual(kesselRank(1, [4], true), { tier: 2, kind: "sylopDeval", v: 4 });   // Devaluation: the Sylop is a 0
  const order = (mods, ...hs) => [...hs].sort((a, b) => kesselCmp(a, b, mods));
  assert.deepEqual(order({}, gap2, pair3, pair1, pure), [pure, pair1, pair3, gap2]);
  assert.deepEqual(order({ cook: true }, pair1, pair3), [pair3, pair1]);              // Cooked Books: highest pair wins
  assert.deepEqual(order({ prime: 3 }, pair1, pair3), [pair3, pair1]);                // Prime Sabacc: closest to the die
});
