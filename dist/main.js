"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerToolPkg = registerToolPkg;
exports.onSystemPromptCompose = onSystemPromptCompose;
const index_ui_js_1 = __importDefault(require("./ui/opencode_go_quota/index.ui.js"));
const config_js_1 = require("./shared/config.js");
const quota_js_1 = require("./shared/quota.js");
const injection_js_1 = require("./shared/injection.js");
const quota_float_ui_js_1 = __importDefault(require("./ui/quota-float.ui.js"));
const quota_window_js_1 = require("./ui/quota-window.js");
let hookQueue = Promise.resolve();
function registerToolPkg() {
    // Operit uses a toolbox UI module for both the toolbox and the plugin details config card.
    ToolPkg.registerToolboxUiModule({
        id: "opencode_go_quota", runtime: "compose_dsl", screen: index_ui_js_1.default, params: {},
        title: { zh: "OpenCode Go 额度与设置", en: "OpenCode Go Usage & Settings" },
    });
    ToolPkg.registerUiRoute({
        id: "quota_float", route: quota_window_js_1.WINDOW_ROUTE, runtime: "compose_dsl", screen: quota_float_ui_js_1.default, params: {},
        title: { zh: "Go 额度悬浮窗", en: "Go quota overlay" },
    });
    ToolPkg.registerSystemPromptComposeHook({
        id: "opencode_go_quota_inject",
        function: onSystemPromptCompose,
    });
    return true;
}
async function onSystemPromptCompose(event) {
    const stage = String(event.eventName || event.event || "");
    if (stage !== "after_compose_system_prompt")
        return null;
    let release;
    const previous = hookQueue;
    hookQueue = new Promise(resolve => { release = resolve; });
    await previous;
    try {
        const config = await (0, config_js_1.loadConfig)();
        if (!config.enabled || !config.apiKey)
            return null;
        const result = await (0, quota_js_1.getQuotaSnapshot)(false);
        if (!result.success)
            return null;
        const highest = (0, quota_js_1.highestUsage)(result);
        const overThreshold = highest.window.usagePercent >= config.usageThresholdPercent;
        let needRemind = false;
        if (overThreshold) {
            const state = await (0, config_js_1.readReminderState)();
            state.turnCount += 1;
            if (state.turnCount >= config.remindEveryNTurns) {
                needRemind = true;
                await (0, config_js_1.writeReminderState)({ turnCount: 0, lastRemindAt: Date.now() });
            }
            else {
                await (0, config_js_1.writeReminderState)(state);
                if (!config.alwaysInjectUsage)
                    return null;
            }
        }
        else {
            await (0, config_js_1.writeReminderState)({ turnCount: 0, lastRemindAt: 0 });
            if (!config.alwaysInjectUsage)
                return null;
        }
        const injection = (0, injection_js_1.buildQuotaInjection)(result, config, needRemind);
        const current = String(event.eventPayload?.systemPrompt || "").trim();
        return { systemPrompt: current ? `${current}\n\n${injection}` : injection };
    }
    catch (error) {
        console.log("opencode_go_quota injection skipped", String(error?.message || error));
        return null;
    }
    finally {
        release();
    }
}
