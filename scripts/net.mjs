/**
 * GM relay — lets a non-GM player perform privileged card/flag mutations.
 *
 * Why: Foundry's Cards permissions are {view:"LIMITED", update:"OWNER"} and card ops
 * (pass/draw/deal) + setFlag mutate the deck / discards / piles, which players do NOT own.
 * There is no built-in GM delegation, so a player calling `deck.pass(...)` is rejected.
 * Here the player emits a request over the module socket; the primary active GM executes the
 * allow-listed operation on the real (owned) documents and replies. The deck stays LIMITED
 * (players never need to own or write it), so its contents remain out of the sheet UI.
 *
 * Public helpers run DIRECTLY when the caller is a GM (owns everything) and RELAY otherwise,
 * so call sites are identical regardless of who runs the macro.
 */
import { MOD } from "./util.mjs";

const CH = `module.${MOD}`;
const pending = new Map();            // requestId -> {resolve, reject}
const isStack = c => !!(c?.flags?.[MOD]?.role);   // only touch sabacc-managed stacks

// ---- allow-listed privileged operations (executed on the GM client) ----
const EXEC = {
  async pass({ from, to, ids, options }) {
    const f = game.cards.get(from), tt = game.cards.get(to);
    if (!isStack(f) || !isStack(tt)) throw new Error("relay.pass: non-sabacc stack");
    await f.pass(tt, ids, { chatNotification: false, ...(options || {}) });
    return true;
  },
  async draw({ hand, deck, n, how, options }) {
    const h = game.cards.get(hand), d = game.cards.get(deck);
    if (!isStack(h) || !isStack(d)) throw new Error("relay.draw: non-sabacc stack");
    await h.draw(d, n, { how, chatNotification: false, ...(options || {}) });
    return true;
  },
  async deal({ deck, to, n, how, options }) {
    const d = game.cards.get(deck), hs = (to || []).map(id => game.cards.get(id));
    if (!isStack(d) || hs.some(h => !isStack(h))) throw new Error("relay.deal: non-sabacc stack");
    await d.deal(hs, n, { how, chatNotification: false, ...(options || {}) });
    return true;
  },
  async setFlag({ stack, scope, key, value }) {
    const s = game.cards.get(stack);
    if (!isStack(s)) throw new Error("relay.setFlag: non-sabacc stack");
    await s.setFlag(scope, key, value);
    return true;
  },
  async unsetFlag({ stack, scope, key }) {
    const s = game.cards.get(stack);
    if (!isStack(s)) throw new Error("relay.unsetFlag: non-sabacc stack");
    await s.unsetFlag(scope, key);
    return true;
  },
  async resetFlag({ stack, scope, key, value }) {   // unset (clear merge) then set
    const s = game.cards.get(stack);
    if (!isStack(s)) throw new Error("relay.resetFlag: non-sabacc stack");
    await s.unsetFlag(scope, key).catch(() => {});
    await s.setFlag(scope, key, value);
    return true;
  },
};

/** Install the socket listener. Every client runs this; only the primary GM executes requests. */
export function registerNet() {
  game.socket.on(CH, async msg => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "res") {
      const p = pending.get(msg.id);
      if (p) { pending.delete(msg.id); msg.ok ? p.resolve(msg.result) : p.reject(new Error(msg.error)); }
      return;
    }
    if (msg.type === "req") {
      if (game.user !== game.users.activeGM) return;   // exactly one executor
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

function relay(op, payload) {
  if (!game.users.activeGM) {
    ui.notifications?.error(game.i18n.localize("SBWK.net.noGM"));
    return Promise.reject(new Error("no active GM to process the action"));
  }
  return new Promise((resolve, reject) => {
    const id = foundry.utils.randomID();
    pending.set(id, { resolve, reject });
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        ui.notifications?.warn(game.i18n.localize("SBWK.net.timeout"));
        reject(new Error("GM relay timeout"));
      }
    }, 20000);
    game.socket.emit(CH, { type: "req", id, op, payload, from: game.user.id });
  });
}

const via = (op, payload) => (game.user.isGM ? EXEC[op](payload) : relay(op, payload));

// ---- public API (identical call sites for GM and player) ----
export const passCards   = (from, to, ids, options)   => via("pass",   { from: from.id, to: to.id, ids, options });
export const drawCards   = (hand, deck, n, how, options) => via("draw", { hand: hand.id, deck: deck.id, n, how, options });
export const dealCards   = (deck, toHands, n, how, options) => via("deal", { deck: deck.id, to: toHands.map(h => h.id), n, how, options });
export const setStackFlag   = (stack, scope, key, value) => via("setFlag",   { stack: stack.id, scope, key, value });
export const unsetStackFlag = (stack, scope, key)        => via("unsetFlag", { stack: stack.id, scope, key });
export const resetStackFlag = (stack, scope, key, value) => via("resetFlag", { stack: stack.id, scope, key, value });
