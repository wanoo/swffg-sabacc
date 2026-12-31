/** Sabacc — entry point. Exposes the API and offers first-run content install. */
import { MOD, t, openDialog } from "./util.mjs";
import { installContent } from "./installer.mjs";
import { registerNet } from "./net.mjs";

const LOGIC = {
  "sabacc-lobby":      () => import("./logic/sabacc-lobby.mjs"),
  "spike-new-round":   () => import("./logic/spike-new-round.mjs"),
  "spike-my-hand":     () => import("./logic/spike-my-hand.mjs"),
  "spike-dice":        () => import("./logic/spike-dice.mjs"),
  "spike-reveal":      () => import("./logic/spike-reveal.mjs"),
  "spike-pots":        () => import("./logic/spike-pots.mjs"),
  "kessel-new-game":   () => import("./logic/kessel-new-game.mjs"),
  "kessel-my-hand":    () => import("./logic/kessel-my-hand.mjs"),
  "kessel-tokens-pot": () => import("./logic/kessel-tokens-pot.mjs"),
  "kessel-reveal":     () => import("./logic/kessel-reveal.mjs"),
  "croupier":          () => import("./logic/croupier.mjs"),
};

Hooks.once("init", () => {
  game.settings.register(MOD, "installedVersion", { scope: "world", config: false, type: String, default: "" });
  game.settings.registerMenu(MOD, "installMenu", {
    name: "SBWK.settings.install.name", label: "SBWK.settings.install.label",
    hint: "SBWK.settings.install.hint", icon: "fas fa-box-open", restricted: true,
    type: class extends foundry.applications.api.ApplicationV2 {
      async render() { installContent({ force: true }); return this; }
    },
  });
});

Hooks.once("ready", async () => {
  registerNet();   // GM relay for player-initiated card/flag mutations
  const mod = game.modules.get(MOD);
  mod.api = {
    run: async (slug, scope = {}) => {
      const loader = LOGIC[slug];
      if (!loader) return ui.notifications.error(`[${MOD}] unknown action: ${slug}`);
      const { default: fn } = await loader();
      return fn(scope);
    },
    install: installContent,
  };
  // First-run install offer (GM only)
  if (game.user.isGM && game.settings.get(MOD, "installedVersion") === "") {
    openDialog({
      title: t("install.title"),
      content: `<p>${t("install.prompt")}</p><p style="font-size:12px;opacity:.8">${t("install.promptHint")}</p>`,
      buttons: {
        yes: { icon: '<i class="fas fa-box-open"></i>', label: t("install.yes"), callback: () => installContent({}) },
        later: { icon: '<i class="fas fa-clock"></i>', label: t("install.later"),
          callback: () => game.settings.set(MOD, "installedVersion", "declined") },
      },
      default: "yes",
    });
  }
});
