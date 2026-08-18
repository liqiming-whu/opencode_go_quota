import sidebarUI from "./ui/opencode_go_quota/index.ui.js";
import { loadConfig, readReminderState, writeReminderState } from "./shared/config.js";
import { getQuotaSnapshot, highestUsage } from "./shared/quota.js";
import { buildQuotaInjection } from "./shared/injection.js";

export const OPENCODE_GO_QUOTA_ROUTE = "toolpkg:opencode_go_quota:ui:opencode_go_quota";
let hookQueue: Promise<void> = Promise.resolve();

export function registerToolPkg(): boolean {
  ToolPkg.registerUiRoute({
    id: "opencode_go_quota",
    route: OPENCODE_GO_QUOTA_ROUTE,
    runtime: "compose_dsl",
    screen: sidebarUI,
    params: {},
    title: { zh: "OpenCode Go额度提醒", en: "OpenCode Go Quota Watch" },
  });
  ToolPkg.registerNavigationEntry({
    id: "opencode_go_quota_entry",
    route: OPENCODE_GO_QUOTA_ROUTE,
    surface: "main_sidebar_plugins",
    title: { zh: "OpenCode Go额度提醒", en: "OpenCode Go Quota Watch" },
    icon: "DataUsage",
    order: 130,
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