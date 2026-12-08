import quotaScreen from "./ui/opencode_go_quota/index.ui.js";
import { loadConfig, readReminderState, writeReminderState } from "./shared/config.js";
import { getQuotaSnapshot, highestUsage } from "./shared/quota.js";
import { buildQuotaInjection } from "./shared/injection.js";

import floatUI from "./ui/quota-float.ui.js";
import { WINDOW_ROUTE } from "./ui/quota-window.js";
let hookQueue: Promise<void> = Promise.resolve();

export function registerToolPkg(): boolean {
  // Operit uses a toolbox UI module for both the toolbox and the plugin details config card.
  ToolPkg.registerToolboxUiModule({
    id: "opencode_go_quota", runtime: "compose_dsl", screen: quotaScreen, params: {},
    title: { zh: "OpenCode Go 额度与设置", en: "OpenCode Go Usage & Settings" },
  });
  ToolPkg.registerUiRoute({
    id: "quota_float", route: WINDOW_ROUTE, runtime: "compose_dsl", screen: floatUI, params: {},
    title: { zh: "Go 额度悬浮窗", en: "Go quota overlay" },
  });
  ToolPkg.registerSystemPromptComposeHook({
    id: "opencode_go_quota_inject",
    function: onSystemPromptCompose,
  });
  return true;
}

export async function onSystemPromptCompose(
  event: ToolPkg.SystemPromptComposeHookEvent
): Promise<ToolPkg.PromptHookObjectResult | null> {
  const stage = String(event.eventName || event.event || "");
  if (stage !== "after_compose_system_prompt") return null;

  let release!: () => void;
  const previous = hookQueue;
  hookQueue = new Promise<void>(resolve => { release = resolve; });
  await previous;
  try {
    const config = await loadConfig();
    if (!config.enabled || !config.apiKey) return null;
    const result = await getQuotaSnapshot(false);
    if (!result.success) return null;

    const highest = highestUsage(result);
    const overThreshold = highest.window.usagePercent >= config.usageThresholdPercent;
    let needRemind = false;
    if (overThreshold) {
      const state = await readReminderState();
      state.turnCount += 1;
      if (state.turnCount >= config.remindEveryNTurns) {
        needRemind = true;
        await writeReminderState({ turnCount: 0, lastRemindAt: Date.now() });
      } else {
        await writeReminderState(state);
        if (!config.alwaysInjectUsage) return null;
      }
    } else {
      await writeReminderState({ turnCount: 0, lastRemindAt: 0 });
      if (!config.alwaysInjectUsage) return null;
    }

    const injection = buildQuotaInjection(result, config, needRemind);
    const current = String(event.eventPayload?.systemPrompt || "").trim();
    return { systemPrompt: current ? `${current}\n\n${injection}` : injection };
  } catch (error) {
    console.log("opencode_go_quota injection skipped", String((error as any)?.message || error));
    return null;
  } finally {
    release();
  }
}
