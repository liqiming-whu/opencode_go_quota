"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clear_api_key = exports.set_float_mode = exports.save_settings = exports.save_api_key = exports.get_config = exports.query_quota = void 0;
exports.main = main;
/* METADATA
{
  "name": "opencode_go_quota_tools",
  "display_name": { "zh": "OpenCode Go额度工具集", "en": "OpenCode Go Quota Tools" },
  "description": "查询OpenCode Go额度、管理本机API Key及提醒配置。",
  "category": "Network",
  "tools": [
    { "name": "query_quota", "description": "查询OpenCode Go官方5小时/周/月额度。", "parameters": [{ "name": "force_refresh", "description": "是否忽略缓存强制刷新", "type": "boolean", "required": false }] },
    { "name": "get_config", "description": "读取API Key配置状态和额度提醒规则，不返回明文Key。", "parameters": [] },
    { "name": "save_api_key", "description": "把OpenCode Go API Key仅保存到本机。", "parameters": [{ "name": "api_key", "description": "OpenCode Go API Key", "type": "string", "required": true }] },
    { "name": "save_settings", "description": "保存额度注入与提醒设置。", "parameters": [
      { "name": "enabled", "description": "启用提示词注入和提醒", "type": "boolean", "required": true },
      { "name": "usage_threshold_percent", "description": "已用百分比提醒阈值0-100", "type": "number", "required": true },
      { "name": "remind_every_n_turns", "description": "每N轮提醒一次", "type": "number", "required": true },
      { "name": "always_inject_usage", "description": "额度充足时也注入快照", "type": "boolean", "required": true },
      { "name": "min_check_interval_minutes", "description": "最小刷新间隔分钟", "type": "number", "required": true },
      { "name": "custom_reminder_text", "description": "自定义提醒模板", "type": "string", "required": false }
    ] },
    { "name": "set_float_mode", "description": "设置悬浮窗是否只显示 5 小时用量，不改变提醒或 Key。", "parameters": [{ "name": "rolling_only", "description": "true 仅显示 5 小时，false 显示全部三个窗口", "type": "boolean", "required": true }] },
    { "name": "clear_api_key", "description": "清除新配置中的API Key；旧配置不会被删除。", "parameters": [] }
  ]
}
*/
const config_js_1 = require("../shared/config.js");
const quota_js_1 = require("../shared/quota.js");
async function queryQuota(params) {
    return (0, quota_js_1.getQuotaSnapshot)(Boolean(params?.force_refresh));
}
async function getConfig() {
    const config = await (0, config_js_1.loadConfig)();
    return {
        success: true,
        configured: Boolean(config.apiKey),
        key_masked: (0, config_js_1.maskKey)(config.apiKey),
        updated_at: config.updatedAt,
        config_path: config_js_1.CONFIG_PATH,
        settings: {
            floating_rolling_only: await (0, config_js_1.readFloatMode)(),
            enabled: config.enabled,
            usage_threshold_percent: config.usageThresholdPercent,
            remind_every_n_turns: config.remindEveryNTurns,
            always_inject_usage: config.alwaysInjectUsage,
            min_check_interval_minutes: config.minCheckIntervalMinutes,
            custom_reminder_text: config.customReminderText,
        },
    };
}
async function saveApiKey(params) {
    const apiKey = String(params?.api_key || "").trim();
    if (!apiKey)
        return { success: false, error: "api_key不能为空" };
    const config = await (0, config_js_1.saveConfig)({ apiKey });
    return { success: true, message: "API Key已保存到本机", key_masked: (0, config_js_1.maskKey)(config.apiKey) };
}
async function saveSettings(params) {
    const threshold = Number(params?.usage_threshold_percent);
    const turns = Number(params?.remind_every_n_turns);
    const interval = Number(params?.min_check_interval_minutes);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100)
        return { success: false, error: "提醒阈值必须为0-100" };
    if (!Number.isFinite(turns) || turns < 1)
        return { success: false, error: "提醒频率必须至少为1轮" };
    if (!Number.isFinite(interval) || interval < 0)
        return { success: false, error: "刷新间隔不能为负数" };
    await (0, config_js_1.saveConfig)({
        enabled: Boolean(params?.enabled),
        usageThresholdPercent: threshold,
        remindEveryNTurns: Math.floor(turns),
        alwaysInjectUsage: Boolean(params?.always_inject_usage),
        minCheckIntervalMinutes: interval,
        customReminderText: String(params?.custom_reminder_text || ""),
    });
    return { success: true, message: "额度提醒设置已保存" };
}
async function clearKey() {
    await (0, config_js_1.clearApiKey)();
    return { success: true, message: "API Key已清除" };
}
async function wrap(fn, params) {
    try {
        const result = await fn(params || {});
        complete({ success: Boolean(result.success), message: result.error || result.message || "OK", ...result });
    }
    catch (error) {
        const message = `工具执行失败: ${String(error?.message || error)}`;
        complete({ success: false, message, error: message });
    }
}
const query_quota = (params) => wrap(queryQuota, params);
exports.query_quota = query_quota;
const get_config = (params) => wrap(getConfig, params);
exports.get_config = get_config;
const save_api_key = (params) => wrap(saveApiKey, params);
exports.save_api_key = save_api_key;
const save_settings = (params) => wrap(saveSettings, params);
exports.save_settings = save_settings;
const set_float_mode = (params) => wrap(async (p) => {
    const value = p?.rolling_only;
    if (![true, false, 'true', 'false'].includes(value))
        return { success: false, error: 'rolling_only 必须为布尔值' };
    const rollingOnly = value === true || value === 'true';
    await (0, config_js_1.writeFloatMode)(rollingOnly);
    return { success: true, floating_rolling_only: rollingOnly };
}, params);
exports.set_float_mode = set_float_mode;
const clear_api_key = (params) => wrap(clearKey, params);
exports.clear_api_key = clear_api_key;
async function main() {
    complete({ success: true, message: "OpenCode Go额度工具集加载完成" });
}
