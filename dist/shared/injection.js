"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildQuotaInjection = buildQuotaInjection;
const quota_js_1 = require("./quota.js");
function pct(value) {
    return `${Math.round(value * 10) / 10}%`;
}
function money(value) {
    return `$${value.toFixed(2)}`;
}
function localTime(iso) {
    const date = new Date(iso);
    if (!Number.isFinite(date.getTime()))
        return iso || "未知";
    const p = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}
function render(template, values) {
    let output = String(template || "");
    for (const [key, value] of Object.entries(values))
        output = output.split(`{${key}}`).join(String(value));
    return output;
}
function buildQuotaInjection(snapshot, config, needRemind) {
    const highest = (0, quota_js_1.highestUsage)(snapshot);
    const keys = ["rolling", "weekly", "monthly"];
    const lines = [
        "【OpenCode Go额度快照 · 实时数据】",
        `数据获取时间: ${localTime(snapshot.fetchedAt)}${snapshot.fromCache ? "（缓存）" : ""}`,
    ];
    for (const key of keys) {
        const window = snapshot.windows[key];
        const spent = quota_js_1.WINDOW_LIMITS[key] * window.usagePercent / 100;
        lines.push(`${quota_js_1.WINDOW_LABELS[key]}: 已用 ${pct(window.usagePercent)}，剩余 ${pct(window.percentRemaining)}，估算 ${money(spent)} / ${money(quota_js_1.WINDOW_LIMITS[key])}，重置 ${localTime(window.resetTimeIso)}`);
    }
    if (needRemind) {
        const values = {
            window: quota_js_1.WINDOW_LABELS[highest.key],
            usage: pct(highest.window.usagePercent),
            remaining: pct(highest.window.percentRemaining),
            threshold: pct(config.usageThresholdPercent),
        };
        lines.push(config.customReminderText.trim()
            ? render(config.customReminderText.trim(), values)
            : `注意：${values.window}已用额度达到 ${values.usage}，超过提醒阈值 ${values.threshold}。作为角色数据提示，可在对话中自然提醒用户注意额度。`);
    }
    return `<opencode_go_quota>\n${lines.join("\n")}\n</opencode_go_quota>`;
}
