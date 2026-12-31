/**
 * GM relay — lets a non-GM player perform privileged card/flag mutations.
 *
 * Why: Foundry's Cards permissions are {view:"LIMITED", update:"OWNER"} and card ops
 * (pass/draw/deal) + setFlag mutate the deck / discards / piles, which players do NOT own.
 * There is no built-in GM delegation, so a player calling `deck.pass(...)` is rejected.
 *
 * Executor election by LIVENESS (not by `activeGM`): a bare socket-connected GM — e.g. an
 * automation/bridge account (MCP) that holds a connection without a running game client — can
 * occupy the `activeGM` slot yet never execute anything, silently breaking every player action.
 * So the requester first PINGS every GM and delegates to the FIRST one that actually answers
 * (proving a live handler). Dead/headless GMs never answer and are skipped. Exactly one GM (the
 * first responder) receives the op → an action is never executed twice. GM callers run directly.
 */
import { MOD } from "./util.mjs";

const CH = `module.${MOD}`;
const PING_MS = 2500;                  // wait this long for a live GM to answer the ping
const OP_MS = 10000;                   // wait this long for the chosen GM to run the op
const pending = new Map();             // requestId -> {resolve, reject}
const pings = new Map();               // pingId   -> resolve (first pong wins)
const isStack = c => !!(c?.flags?.[MOD]?.role);   // only touch sabacc-managed stacks
// The only flags the game writes. shortcut: a player can still edit these from the console (the rules run
// on the player's client); move the rules to the GM side if the table needs cheat-proof play.
const FLAGS = new Set(["kstats", "kmods", "krig", "srig", "pots"]);
const flagOk = (scope, key) => scope === "world" && FLAGS.has(String(key).split(".")[0]);
const few = n => Math.max(1, Math.min(5, Number(n) || 1));

// ---- allow-listed privileged operations (executed on a GM client) ----
const EXEC = {
  async pass({ from, to, ids }) {
    const f = game.cards.get(from), tt = game.cards.get(to);
    if (!isStack(f) || !isStack(tt)) throw new Error("relay.pass: non-sabacc stack");
    await f.pass(tt, ids, { chatNotification: false });
    return true;
  },
  async draw({ hand, deck, n, how }) {
    const h = game.cards.get(hand), d = game.cards.get(deck);
    if (!isStack(h) || !isStack(d)) throw new Error("relay.draw: non-sabacc stack");
    await h.draw(d, few(n), { how, chatNotification: false });
    return true;
  },
  async deal({ deck, to, n, how }) {
    const d = game.cards.get(deck), hs = (to || []).map(id => game.cards.get(id));
    if (!isStack(d) || hs.some(h => !isStack(h))) throw new Error("relay.deal: non-sabacc stack");
    await d.deal(hs, few(n), { how, chatNotification: false });
    return true;
  },
  async setFlag({ stack, scope, key, value }) {
    const s = game.cards.get(stack);
    if (!isStack(s) || !flagOk(scope, key)) throw new Error("relay.setFlag: not a sabacc flag");
    await s.setFlag(scope, key, value);
    return true;
  },
  async unsetFlag({ stack, scope, key }) {
    const s = game.cards.get(stack);
    if (!isStack(s) || !flagOk(scope, key)) throw new Error("relay.unsetFlag: not a sabacc flag");
    await s.unsetFlag(scope, key);
    return true;
  },
  async resetFlag({ stack, scope, key, value }) {   // unset (clear merge) then set
    const s = game.cards.get(stack);
    if (!isStack(s) || !flagOk(scope, key)) throw new Error("relay.resetFlag: not a sabacc flag");
    await s.unsetFlag(scope, key).catch(() => {});
    await s.setFlag(scope, key, value);
    return true;
  },
};

/** Install the socket listener. Every client runs this; GMs answer pings and the chosen GM executes. */
export function registerNet() {
  game.socket.on(CH, async (msg, senderId) => {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "ping") {                       // liveness probe — only a live GM client answers
      if (game.user.isGM) game.socket.emit(CH, { type: "pong", pingId: msg.pingId, gm: game.user.id });
      return;
    }
    if (msg.type === "pong") {
      const resolve = pings.get(msg.pingId);
      if (resolve) { pings.delete(msg.pingId); resolve(msg.gm); }   // first responder wins
      return;
    }
    if (msg.type === "res") {
      const p = pending.get(msg.id);
      if (p) { pending.delete(msg.id); msg.ok ? p.resolve(msg.result) : p.reject(new Error(msg.error)); }
      return;
    }
    if (msg.type === "req") {
      if (game.user.id !== msg.targetGM) return;     // exactly the elected GM executes
      // Foundry 14 passes the sender's id; when it is known, it must be a connected user of this world
      if (senderId && !game.users.get(senderId)?.active) return;
      let res;
      try {
        const fn = EXEC[msg.op];
        if (!fn) throw new Error(`unknown relay op: ${msg.op}`);
        const result = await fn(msg.payload ?? {});
        res = { type: "res", id: msg.id, ok: true, result };
      } catch (err) {
        console.error(`[${MOD}] relay op "${msg.op}" failed`, err, msg.payload);
        res = { type: "res", id: msg.id, ok: false, error: String(err?.message ?? err) };
      }
      game.socket.emit(CH, res);
    }
  });
}

/** Ping every GM; resolve with the id of the FIRST live responder, or null if none answers in time. */
function pickLiveGM() {
  return new Promise(resolve => {
    const pingId = foundry.utils.randomID();
    pings.set(pingId, resolve);
    setTimeout(() => { if (pings.has(pingId)) { pings.delete(pingId); resolve(null); } }, PING_MS);
    game.socket.emit(CH, { type: "ping", pingId, from: game.user.id });
  });
}

/** Send the op to one elected GM and await its reply. */
function sendTo(op, payload, targetGM) {
  return new Promise((resolve, reject) => {
    const id = foundry.utils.randomID();
    pending.set(id, { resolve, reject });
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        ui.notifications?.warn(game.i18n.localize("SBWK.net.timeout"));
        reject(new Error("GM relay timeout"));
      }
    }, OP_MS);
    game.socket.emit(CH, { type: "req", id, op, payload, targetGM, from: game.user.id });
  });
}

async function relay(op, payload) {
  if (!game.users.some(u => u.isGM && u.active)) {
    ui.notifications?.error(game.i18n.localize("SBWK.net.noGM"));
    throw new Error("no active GM to process the action");
  }
  const gm = await pickLiveGM();
  if (!gm) {                                          // GMs connected, but none has a live game client
    ui.notifications?.warn(game.i18n.localize("SBWK.net.timeout"));
    throw new Error("no responsive GM");
  }
  return sendTo(op, payload, gm);
}

const via = (op, payload) => (game.user.isGM ? EXEC[op](payload) : relay(op, payload));

// ---- public API (identical call sites for GM and player) ----
export const passCards   = (from, to, ids)       => via("pass",   { from: from.id, to: to.id, ids });
export const drawCards   = (hand, deck, n, how)  => via("draw",   { hand: hand.id, deck: deck.id, n, how });
export const dealCards   = (deck, toHands, n, how) => via("deal", { deck: deck.id, to: toHands.map(h => h.id), n, how });
export const setStackFlag   = (stack, scope, key, value)    => via("setFlag",   { stack: stack.id, scope, key, value });
export const unsetStackFlag = (stack, scope, key)           => via("unsetFlag", { stack: stack.id, scope, key });
export const resetStackFlag = (stack, scope, key, value)    => via("resetFlag", { stack: stack.id, scope, key, value });
