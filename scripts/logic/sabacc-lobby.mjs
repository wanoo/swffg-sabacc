// Sabacc lobby — GM picks which Sabacc variant to launch (Kessel Sabacc or Corellian Spike).
import { t, findMacro } from "../util.mjs";

export default async function run(scope = {}) {
  if(!game.user.isGM){ ui.notifications.warn(t("spike.lobby.gmOnly")); return; }
  new Dialog({ title:t("spike.lobby.title"),
    content:`<div style="font-size:13px">
      <div style="border:1px solid #a34a32;border-radius:8px;padding:8px;margin:4px 0"><b>${t("spike.lobby.kesselTitle")}</b> <span style="opacity:.7">${t("spike.lobby.kesselSub")}</span><br>
        <span style="font-size:12px">${t("spike.lobby.kesselDesc")}</span></div>
      <div style="border:1px solid #12606e;border-radius:8px;padding:8px;margin:4px 0"><b>${t("spike.lobby.spikeTitle")}</b> <span style="opacity:.7">${t("spike.lobby.spikeSub")}</span><br>
        <span style="font-size:12px">${t("spike.lobby.spikeDesc")}</span></div>
      <hr><div style="font-size:11px;opacity:.8">${t("spike.lobby.flow")}</div></div>`,
    buttons:{
      k:{ label:t("spike.lobby.btnKessel"), callback:()=>findMacro("kessel-new-game")?.execute() },
      s:{ label:t("spike.lobby.btnSpike"), callback:()=>findMacro("spike-new-round")?.execute() },
      c:{ label:t("common.cancel") },
    }, default:"k" }, {width:460}).render(true);
}
